import { loadLocalCorpus, localRagReadiness } from './localRetrieval.js'
import { env } from '../../config/env.js'
import { SystemLogModel } from '../../db/systemLog.model.js'
import { FeedbackModel } from '../../db/feedback.model.js'

export function knowledgeCatalog() {
  return { configuredProvider: env.ragProvider, localCatalog: localRagReadiness(),
    documents: loadLocalCorpus().map(doc => ({ id: doc.id, title: doc.title, url: doc.url, scope: doc.scope,
      sourceVersion: doc.sourceVersion, retrievedAt: doc.retrievedAt, reviewBy: doc.reviewBy,
      license: doc.license, licenseUrl: doc.licenseUrl, termsUrl: doc.termsUrl, adapted: doc.adapted,
      rightsReviewedAt: doc.rightsReviewedAt })),
  }
}

export async function observedEvaluation() {
  const since = new Date(Date.now() - 30 * 86400000)
  const localModelModes = ['local_document_rag', 'local_conversation_router']
  const [summary, models, ratings] = await Promise.all([
    SystemLogModel.aggregate([
      { $match: { type: 'perf', 'meta.modelMode': { $in: localModelModes }, createdAt: { $gte: since } } },
      { $group: { _id: null, requests: { $sum: 1 },
        withSources: { $sum: { $cond: [{ $gt: [{ $size: { $cond: [{ $isArray: '$meta.sourcesUsed' }, '$meta.sourcesUsed', []] } }, 0] }, 1, 0] } },
        withoutSources: { $sum: { $cond: [{ $eq: [{ $size: { $cond: [{ $isArray: '$meta.sourcesUsed' }, '$meta.sourcesUsed', []] } }, 0] }, 1, 0] } },
        abstentions: { $sum: { $cond: [{ $eq: ['$meta.abstained', true] }, 1, 0] } },
        generationUnknown: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$meta.generationUsed', null] }, null] }, 1, 0] } },
        averageDurationMs: { $avg: '$meta.durationMs' },
      } },
    ]),
    SystemLogModel.aggregate([
      { $match: { type: 'perf', 'meta.modelMode': { $in: localModelModes }, createdAt: { $gte: since } } },
      { $group: { _id: { $ifNull: ['$meta.model', 'unrecorded'] }, requests: { $sum: 1 } } },
      { $sort: { requests: -1 } },
    ]),
    FeedbackModel.aggregate([
      { $match: { responseRating: { $in: ['helpful', 'not_helpful'] }, createdAt: { $gte: since } } },
      { $group: { _id: '$responseRating', count: { $sum: 1 } } },
    ]),
  ])
  const data = summary[0]
  return { windowDays: 30, since, generatedAt: new Date(), scope: 'observed_operations_only', clinicallyValidated: false,
    requests: data?.requests || 0, withSources: data?.withSources || 0, withoutSources: data?.withoutSources || 0,
    abstentions: data?.abstentions || 0,
    generationUnknown: data?.generationUnknown || 0, averageDurationMs: data?.averageDurationMs == null ? null : Math.round(data.averageDurationMs),
    models: models.map(item => ({ model: item._id, requests: item.requests })),
    ratings: { helpful: ratings.find(item => item._id === 'helpful')?.count || 0,
      notHelpful: ratings.find(item => item._id === 'not_helpful')?.count || 0 },
  }
}
