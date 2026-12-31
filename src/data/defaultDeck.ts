import type { Deck } from '../types/vocab';
import { parseImportText, parsedItemToCard } from '../utils/parser';

export const USER_VOCAB_RAW = `resolve\t(v) giải quyết (vấn đề)
abide by\ttuân theo
consume\ttiêu thụ
typing\tđánh máy
washing\tgiặt giũ
holding\tcầm, nắm
wearing\tmặc
lifting\tnâng lên
arranging\tsắp xếp
standing\tđứng
cutting\tcắt
fixing\tsửa chữa
painting\tvẽ
paying\ttrả tiền
carrying\tmang
bathtub\tbồn tắm
rack\tgiá để đồ
determine\t(v) xác định
agreement\t(n) thỏa thuận
provision\t(n) sự cung cấp/ điều khoản
Specify\tv. phân loại/ nêu rõ
Assurance\tn. bảo đảm
Satisfy\tv) làm hài lòng
Obligate\t(v) bắt tuân thủ, bắt phải tuân theo
Market\tThị trường
Attract\tv. thu hút
convince\tv. thuyết phục (= persuade)
Compare\t(v) so sánh
Compete\t(v) đấu tranh, cạnh tranh
Fad\t(n) mốt nhất thời
demanding\t(adj) đòi hỏi khắt khe
demand\tnhu cầu
promoting\tquảng bá
contract\tn., v. /'kɔntrækt/ hợp đồng, sự ký hợp đồng; ký kết
Bargaining\tthương lượng
discussed\tthảo luận
engage\tv. tham gia
establish\tv. thành lập
cancellation\tn. sự hủy bỏ
party\t(n) đảng phái, bên, phía (đối tác)
inspiration\tn. sự truyền cảm hứng
persuasion\tn. sự thuyết phục
satisfaction\tn. sự hài lòng
productive\tadj. có hiệu quả
currently\tadv. hiện tại
assuredly\tmột cách chắc chắn
innovation\tsự đổi mới
indicated\tngụ ý
agree\t(v) đồng ý
agreeable\tvừa ý, tán thành (adj)
assure\t(v) bảo đảm, cam đoan
canceled\t(adj) cái gì đó bị hủy bỏ
obligation\t(n) sự bắt buộc
obligatory\t(adj) bắt buộc
provide\t(v) cung cấp
provider\t(n) người cung cấp, nguồn cung cáp
specification\tđặc điểm kỹ thuật, sự làm rõ, sự chỉ rõ
specific\t(adj) cụ thể, rõ ràng
attractive\t(adj) hấp dẫn
comparable\t(adj) có thể so sánh
comparison\t(n) sự so sánh
consumer\t(n) khách hàng
consumable\t(adj) có thể tiêu thụ được
marketing\t(n) sự tiếp thị
marketable\t(adj) có thể bán được trên thị trường
satisfactory\tthỏa đáng (adj)`;

export function createDefaultDeck(): Deck {
  const parsed = parseImportText(USER_VOCAB_RAW, 'tab');
  const now = Date.now();
  return {
    id: 'deck_toeic_core_66',
    title: 'Từ vựng Tiếng Anh — Bộ thẻ mặc định (66 từ)',
    description:
      'Bộ từ vựng TOEIC & giao tiếp công việc được nạp sẵn từ danh sách của bạn (hợp đồng, tiếp thị, hành động, tính từ/danh từ mở rộng).',
    cards: parsed.validItems.map(parsedItemToCard),
    createdAt: now,
    updatedAt: now,
  };
}
