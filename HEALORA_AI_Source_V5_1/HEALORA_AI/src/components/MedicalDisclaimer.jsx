import './MedicalDisclaimer.css'
import { getMedicalDisclaimer } from '../constants/medicalDisclaimer'

export default function MedicalDisclaimer({ lang = 'vi' }) {
  return (
    <aside className="medical-disclaimer" role="note" aria-label={lang === 'en' ? 'AI medical disclaimer' : 'Lưu ý về thông tin AI'}>
      <span className="medical-disclaimer__icon" aria-hidden="true">ⓘ</span>
      <span>{getMedicalDisclaimer(lang)}</span>
    </aside>
  )
}
