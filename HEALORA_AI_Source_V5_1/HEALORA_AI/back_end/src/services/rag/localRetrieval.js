import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { env } from '../../config/env.js'

const corpusPath = new URL('./corpus.json', import.meta.url)
const HOSTS = new Set(['www.nhs.uk'])
const normal = text => text.normalize('NFD').toLowerCase().replace(/\p{M}/gu, '').replace(/đ/g, 'd')
export const documentHash = doc => createHash('sha256').update(JSON.stringify({
  id: doc.id, title: doc.title, url: doc.url, sourceVersion: doc.sourceVersion,
  text: doc.text, summaryVi: doc.summaryVi, scope: doc.scope, retrievedAt: doc.retrievedAt, reviewBy: doc.reviewBy,
  license: doc.license, attribution: doc.attribution, aliases: doc.aliases,
})).digest('hex')

export function documentValidationIssue(doc, now = Date.now()) {
  try {
    const url = new URL(doc.url)
    if (url.protocol !== 'https:' || !HOSTS.has(url.hostname) || url.username || url.password) return 'source_host_not_allowed'
    if (doc.license !== 'OGL-UK-3.0' || doc.adapted !== true ||
      doc.licenseUrl !== 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/' ||
      doc.termsUrl !== 'https://www.nhs.uk/our-policies/terms-and-conditions/') return 'rights_metadata_incomplete'
    if (typeof doc.sourceVersion !== 'string' || !doc.sourceVersion || !doc.rightsReviewedAt) return 'source_review_metadata_missing'
    if (typeof doc.text !== 'string' || doc.text.length <= 80 || doc.text.length >= 4000 ||
      typeof doc.summaryVi !== 'string' || doc.summaryVi.length <= 80 || doc.summaryVi.length >= 4000 ||
      !Array.isArray(doc.aliases) || !doc.aliases.every(value => typeof value === 'string' && value.length > 1)) return 'document_content_invalid'
    const retrievedAt = Date.parse(doc.retrievedAt), reviewBy = Date.parse(doc.reviewBy)
    if (!Number.isFinite(retrievedAt) || !Number.isFinite(reviewBy)) return 'review_dates_invalid'
    if (retrievedAt > now) return 'retrieval_date_in_future'
    if (reviewBy <= now) return 'review_window_expired'
    if (reviewBy - retrievedAt > 7 * 86400000) return 'review_window_exceeds_policy'
    if (doc.sha256 !== documentHash(doc)) return 'content_integrity_mismatch'
    return null
  } catch { return 'document_metadata_invalid' }
}

export function validateDocument(doc, now = Date.now()) {
  return documentValidationIssue(doc, now) === null
}

export function loadLocalCorpus(now = Date.now()) {
  const documents = JSON.parse(readFileSync(corpusPath, 'utf8'))
  if (!Array.isArray(documents) || !documents.length || !documents.every(doc => validateDocument(doc, now))) {
    throw new Error('RAG corpus is empty, expired, unlicensed or failed integrity checks.')
  }
  return documents
}

export function localRagReadiness() {
  try {
    const documents = JSON.parse(readFileSync(corpusPath, 'utf8'))
    if (!Array.isArray(documents) || !documents.length) {
      return { healthy: false, provider: 'local_documents', reason: 'corpus_requires_review', reviewIssues: [{ id: null, reason: 'corpus_empty_or_invalid' }], graphEnabled: false }
    }
    const reviewIssues = documents.flatMap(doc => {
      const reason = documentValidationIssue(doc)
      return reason ? [{ id: typeof doc?.id === 'string' ? doc.id : null, reason }] : []
    })
    if (reviewIssues.length) return { healthy: false, provider: 'local_documents', reason: 'corpus_requires_review', reviewIssues, graphEnabled: false }
    return { healthy: true, provider: 'local_documents', documentCount: documents.length, graphEnabled: false }
  } catch {
    return { healthy: false, provider: 'local_documents', reason: 'corpus_requires_review', reviewIssues: [{ id: null, reason: 'corpus_unreadable_or_invalid_json' }], graphEnabled: false }
  }
}

// Deterministic lexical retrieval remains the baseline and fallback.
// Semantic retrieval below uses only the installed local Ollama embedding model.
export function retrieveLocalDocuments(query, documents = loadLocalCorpus()) {
  const text = ` ${normal(query).replace(/[^a-z0-9]+/g, ' ')} `
  return documents.map(doc => ({ doc, matches: doc.aliases.filter(alias => {
    const phrase = normal(alias).replace(/[^a-z0-9]+/g, ' ')
    return text.includes(` ${phrase} `)
  }).length })).filter(item => item.matches > 0)
    .sort((a, b) => b.matches - a.matches).slice(0, 2).map(item => item.doc)
}

// Preliminary conservative thresholds; they must be recalibrated against a
// larger reviewed query set before any retrieval-quality claim is made.
const MIN_SEMANTIC_SIMILARITY = 0.62
const MIN_SEMANTIC_MARGIN = 0.09
let semanticIndex = null

// Semantic similarity alone can confuse nearby health topics (for example,
// knee joint pain and headache). Keep explicit topic anchors aligned with the
// reviewed document title/aliases before adding a semantic-only citation.
const TOPIC_ANCHORS = [
  { id: 'headache', pattern: /\b(head|headache|headaches|migraine)\b/ },
  { id: 'fever', pattern: /\b(fever|temperature)\b/ },
  { id: 'joint', pattern: /\b(joint|joints|knee|knees|shoulder|hip|ankle|wrist|elbow)\b/ },
  { id: 'chest', pattern: /\b(chest|heart|lung|lungs)\b/ },
  { id: 'stomach', pattern: /\b(stomach|abdomen|abdominal|belly)\b/ },
  { id: 'skin', pattern: /\b(skin|rash|hives)\b/ },
  { id: 'tooth', pattern: /\b(tooth|teeth|toothache|dental)\b/ },
  { id: 'throat', pattern: /\b(throat|tonsil|tonsils)\b/ },
  { id: 'back', pattern: /\b(back|spine)\b/ },
  { id: 'eye', pattern: /\b(eye|eyes|vision)\b/ },
  { id: 'ear', pattern: /\b(ear|ears|hearing)\b/ },
]

function hasTopicConflict(query, document) {
  const queryText = normal(query).replace(/[^a-z0-9]+/g, ' ')
  const referenceText = normal(`${document.title} ${document.aliases.join(' ')}`).replace(/[^a-z0-9]+/g, ' ')
  const queryTopics = TOPIC_ANCHORS.filter(topic => topic.pattern.test(queryText))
  if (!queryTopics.length) return false
  const referenceTopics = new Set(TOPIC_ANCHORS.filter(topic => topic.pattern.test(referenceText)).map(topic => topic.id))
  return queryTopics.some(topic => !referenceTopics.has(topic.id))
}

function documentEmbeddingText(doc) {
  return `search_document: ${doc.title}. ${doc.scope}. ${doc.aliases.join(', ')}. ${doc.text}`
}

async function embedLocal(texts) {
  if (env.aiProvider !== 'ollama' || !env.ollamaUrl || !env.ollamaEmbeddingModel) return null
  const response = await fetch(`${env.ollamaUrl}/api/embed`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env.ollamaEmbeddingModel, input: texts }),
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok) return null
  const data = await response.json()
  const vectors = data.embeddings
  if (!Array.isArray(vectors) || vectors.length !== texts.length || vectors.some(vector =>
    !Array.isArray(vector) || vector.length === 0 || vector.some(value => !Number.isFinite(value)))) return null
  return vectors.map(vector => Float32Array.from(vector))
}

function vectorCosine(left, right) {
  if (!left || !right || left.length !== right.length) return 0
  let dot = 0, leftNorm = 0, rightNorm = 0
  for (let index = 0; index < left.length; index++) {
    dot += left[index] * right[index]
    leftNorm += left[index] ** 2
    rightNorm += right[index] ** 2
  }
  const denominator = Math.sqrt(leftNorm * rightNorm)
  return denominator ? dot / denominator : 0
}

/**
 * Local hybrid retrieval: exact reviewed aliases always win; Nomic embeddings
 * may add one synonym candidate only above a conservative similarity and
 * top-result margin. If Ollama embeddings are unavailable, lexical retrieval
 * remains the deterministic fallback.
 */
export async function retrieveLocalDocumentsHybrid(query, documents = loadLocalCorpus(), { embedTexts = embedLocal } = {}) {
  const lexical = retrieveLocalDocuments(query, documents)
  if (env.aiProvider !== 'ollama' || !String(query || '').trim() || !documents.length) return lexical

  try {
    const indexKey = `${env.ollamaEmbeddingModel}:${documents.map(doc => `${doc.id}:${doc.sha256}`).join('|')}`
    let vectors = semanticIndex?.key === indexKey ? semanticIndex.vectors : null
    if (!vectors) {
      vectors = await embedTexts(documents.map(documentEmbeddingText))
      if (!vectors || vectors.length !== documents.length) return lexical
      semanticIndex = { key: indexKey, vectors }
    }
    const [queryVector] = await embedTexts([`search_query: ${String(query).slice(0, 1200)}`]) || []
    if (!queryVector) return lexical
    const ranked = documents.map((doc, index) => ({ doc, score: vectorCosine(queryVector, vectors[index]) }))
      .sort((left, right) => right.score - left.score)
    const best = ranked.find(item => !hasTopicConflict(query, item.doc)), second = ranked.find(item => item !== best)
    if (!best || best.score < MIN_SEMANTIC_SIMILARITY || (second && best.score - second.score < MIN_SEMANTIC_MARGIN)) return lexical
    const ordered = [...lexical]
    if (!ordered.some(doc => doc.id === best.doc.id)) ordered.push(best.doc)
    return ordered.slice(0, 2)
  } catch {
    return lexical
  }
}
