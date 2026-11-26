export const SPECIALTIES = [
  { id: 'health_consultation', name: { vi: 'Thông tin sức khỏe và triệu chứng', en: 'Health Consultation' } },
  { id: 'general', name: { vi: 'Đa khoa', en: 'General Medicine' } },
  { id: 'dermatology', name: { vi: 'Da liễu', en: 'Dermatology' } },
  { id: 'nutrition', name: { vi: 'Dinh dưỡng', en: 'Nutrition' } },
]

export function getSpecialty(id) {
  return SPECIALTIES.find((s) => s.id === id) ?? SPECIALTIES[0]
}
