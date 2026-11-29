import type { BuiltinTopic } from './types'

export const time: BuiltinTopic = {
  id: 'time',
  name: 'Thời gian & con số',
  nameEn: 'Time & Numbers',
  emoji: '⏰',
  description: 'Ngày, tuần, tháng, các buổi trong ngày và số đếm lớn.',
  words: [
    ['day', '/deɪ/', 'n', 'ngày', '☀️', 'There are seven days in a week.', 'Một tuần có bảy ngày.'],
    ['week', '/wiːk/', 'n', 'tuần', '📅', 'I go swimming twice a week.', 'Tôi đi bơi hai lần một tuần.'],
    ['month', '/mʌnθ/', 'n', 'tháng', '🗓️', 'My birthday is next month.', 'Sinh nhật tôi vào tháng sau.'],
    ['year', '/jɪr/', 'n', 'năm', '🎆', 'She has lived here for ten years.', 'Cô ấy đã sống ở đây mười năm.'],
    ['hour', '/aʊr/', 'n', 'giờ, tiếng đồng hồ', '⌛', 'The movie lasts two hours.', 'Bộ phim dài hai tiếng.'],
    ['minute', '/ˈmɪn.ɪt/', 'n', 'phút', '⏲️', 'Please wait a minute.', 'Vui lòng đợi một phút.'],
    ['second', '/ˈsek.ənd/', 'n', 'giây', '⏱️', 'The light changes every thirty seconds.', 'Đèn đổi màu sau mỗi ba mươi giây.'],
    ['morning', '/ˈmɔːr.nɪŋ/', 'n', 'buổi sáng', '🌅', 'I drink coffee every morning.', 'Sáng nào tôi cũng uống cà phê.'],
    ['afternoon', '/ˌæf.tɚˈnuːn/', 'n', 'buổi chiều', '🌤️', 'We have a meeting this afternoon.', 'Chiều nay chúng tôi có một cuộc họp.'],
    ['evening', '/ˈiːv.nɪŋ/', 'n', 'buổi tối', '🌆', 'They watch TV in the evening.', 'Họ xem ti vi vào buổi tối.'],
    ['night', '/naɪt/', 'n', 'ban đêm', '🌙', 'The city is quiet at night.', 'Thành phố yên tĩnh vào ban đêm.'],
    ['today', '/təˈdeɪ/', 'adv', 'hôm nay', '📍', 'Today is a beautiful day.', 'Hôm nay là một ngày đẹp trời.'],
    ['tomorrow', '/təˈmɑːr.oʊ/', 'adv', 'ngày mai', '➡️', 'See you tomorrow!', 'Hẹn gặp bạn ngày mai!'],
    ['yesterday', '/ˈjes.tɚ.deɪ/', 'adv', 'hôm qua', '⬅️', 'I met her yesterday at the park.', 'Hôm qua tôi gặp cô ấy ở công viên.'],
    ['weekend', '/ˈwiːk.end/', 'n', 'cuối tuần', '🏖️', 'What are you doing this weekend?', 'Cuối tuần này bạn làm gì?'],
    ['calendar', '/ˈkæl.ən.dɚ/', 'n', 'tờ lịch, cuốn lịch', '📆', 'Mark the date on the calendar.', 'Hãy đánh dấu ngày đó trên lịch.'],
    ['birthday', '/ˈbɝːθ.deɪ/', 'n', 'sinh nhật', '🎂', 'Happy birthday to you!', 'Chúc mừng sinh nhật bạn!'],
    ['number', '/ˈnʌm.bɚ/', 'n', 'con số', '🔢', 'Choose a number from one to ten.', 'Hãy chọn một số từ một đến mười.'],
    ['hundred', '/ˈhʌn.drəd/', 'number', 'một trăm', '💯', 'There are a hundred students in the hall.', 'Có một trăm học sinh trong hội trường.'],
    ['thousand', '/ˈθaʊ.zənd/', 'number', 'một nghìn', '💰', 'The stadium holds fifty thousand people.', 'Sân vận động chứa được năm mươi nghìn người.']
  ]
}
