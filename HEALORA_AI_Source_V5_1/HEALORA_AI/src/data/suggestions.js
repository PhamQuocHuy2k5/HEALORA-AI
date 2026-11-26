// Product prompts ask for reference information, never pretend to diagnose.
export const SUGGESTIONS = [
  { id: 'headache_information', title: { vi: 'Tìm hiểu về đau đầu', en: 'Understand headaches' },
    detail: { vi: 'Thông tin tham khảo và những điều nên mô tả thêm.', en: 'Reference information and details to clarify.' },
    prompt: { vi: 'Tôi muốn tìm hiểu thông tin tham khảo về đau đầu. Bạn cần tôi mô tả thêm những gì?', en: 'I would like reference information about headaches. What details should I share?' } },
  { id: 'adult_fever_information', title: { vi: 'Sốt ở người lớn', en: 'Fever in adults' },
    detail: { vi: 'Làm rõ thời gian, nhiệt độ và mức độ khó chịu.', en: 'Clarify timing, temperature and how you feel.' },
    prompt: { vi: 'Tôi là người lớn và đang bị sốt. Có tài liệu tham khảo nào phù hợp và cần bổ sung thông tin gì?', en: 'I am an adult with a fever. What reference information is available and what details are missing?' } },
  { id: 'describe_symptoms', title: { vi: 'Mô tả triệu chứng rõ hơn', en: 'Describe symptoms clearly' },
    detail: { vi: 'Bắt đầu từ điều bạn đang cảm nhận.', en: 'Start with what you are experiencing.' },
    prompt: { vi: 'Tôi chưa biết nên mô tả triệu chứng như thế nào. Hãy giúp tôi làm rõ thông tin cần chia sẻ.', en: 'I am unsure how to describe my symptoms. Help me clarify what information to share.' } },
  { id: 'reference_scope', title: { vi: 'Hiểu nguồn và giới hạn', en: 'Understand sources and limits' },
    detail: { vi: 'Kiểm tra phạm vi thông tin trước khi sử dụng.', en: 'Check the scope before using information.' },
    prompt: { vi: 'HEALORA hiện có nguồn thông tin nào về đau đầu và sốt ở người lớn? Hãy nói rõ giới hạn.', en: 'What references does HEALORA have about headaches and adult fever? Please explain the limitations.' } },
]