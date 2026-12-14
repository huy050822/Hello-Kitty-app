import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

interface DailyFortune {
  id?: string
  fortune_date: string
  slot_hour?: number
  fortune_text: string
}

type DeviceMotionPermissionConstructor = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

const FORTUNE_POOL: { text: string }[] = [
  { text: 'Mong hôm nay Lam gặp toàn chuyện dễ chịu thôi, còn chuyện gì khó thì mình từ từ giải quyết nha' },
  { text: 'Một niềm vui nho nhỏ đang trên đường tìm tới em yêu vào chiều nay đó' },
  { text: 'Trúc Lam luôn làm tốt hơn em nghĩ rất nhiều, hôm nay cứ tự tin tỏa sáng nha' },
  { text: 'Bbi cứ làm mọi thứ theo nhịp của mình nha, có chuyện gì không như ý thì cũng đừng buồn lâu' },
  { text: 'Hôm nay là ngày tuyệt vời để Chloe nuông chiều bản thân một chút xíu' },
  { text: 'Có người luôn âm thầm cổ vũ và mong em yêu thật vui vẻ suốt cả ngày dài' },
  { text: 'Nếu hôm nay có chuyện làm Lam không vui thì mong em nhớ vẫn có rất nhiều điều thương em' },
  { text: 'May mắn bất ngờ sẽ ghé thăm bbi ngay khi em ít ngờ tới nhất' },
  { text: 'Bước chậm lại một chút, hít thở sâu và tận hưởng một ngày thật dịu dàng nhé Trúc Lam' },
  { text: 'Hôm nay Chloe xứng đáng nhận được thật nhiều sự dịu dàng và yêu thương' },

  { text: 'Có chuyện gì khó quá thì Lam cứ nghỉ một chút rồi tính tiếp, không cần phải tự ép mình đâu' },
  { text: 'Em yêu không cần lúc nào cũng phải vui đâu, cứ là em thôi cũng đã đáng quý lắm rồi' },
  { text: 'Chúc bbi có một ngày thật năng suất nhưng vẫn dư dả thời gian nghỉ ngơi' },
  { text: 'Hôm nay Trúc Lam đi đâu cũng sẽ gặp toàn người dễ thương và chuyện tốt lành' },
  { text: 'Chloe đừng lo xa quá nha, chuyện nào chưa tới thì mình chưa cần phải ôm hết vào lòng đâu' },
  { text: 'Một tin nhắn hoặc cuộc gặp gỡ dễ thương sẽ làm bừng sáng ngày hôm nay của Lam' },
  { text: 'Em yêu nhớ uống đủ nước và ăn ngon miệng trong ngày hôm nay nhé' },
  { text: 'Mong hôm nay bbi có một món ngon, một bài hát hay, hoặc một chuyện nhỏ khiến em vui cả buổi' },
  { text: 'Trúc Lam cứ mạnh dạn làm điều em thích, vận may hôm nay đứng về phía em' },
  { text: 'Chúc Chloe một ngày nhẹ tênh, không áp lực và ngập tràn tiếng cười' },

  { text: 'Dù hôm nay có hơi bận rộn, Lam vẫn sẽ hoàn thành mọi thứ cực kỳ xuất sắc' },
  { text: 'Bbi hôm nay xinh xắn rạng rỡ lắm, tự tin bước ra ngoài đón nắng nha' },
  { text: 'Một cơ hội hay ý tưởng thú vị sẽ bất ngờ lóe lên với em yêu trong hôm nay' },
  { text: 'Hôm nay Trúc Lam sẽ cảm thấy bình yên và nhẹ lòng hơn mọi ngày rất nhiều' },
  { text: 'Mọi cố gắng âm thầm của Chloe thời gian qua sắp mang lại quả ngọt rồi đó' },
  { text: 'Hôm nay thời tiết hay tâm trạng của Lam cũng sẽ đều chiều lòng em hết mực' },
  { text: 'Em yêu không cần phải hoàn hảo mọi lúc, chỉ cần em vui và khỏe mạnh là đủ' },
  { text: 'Vận may nhỏ hôm nay sẽ giúp bbi tiết kiệm được kha khá thời gian và công sức' },
  { text: 'Chúc Trúc Lam hôm nay ăn món gì cũng thấy ngon, đi đâu cũng thấy cảnh đẹp' },
  { text: 'Chloe cứ thong thả thôi nha, không phải việc gì cũng cần hoàn thành thật nhanh đâu' },

  { text: 'Hôm nay Lam sẽ nhận được một lời khen thật lòng khiến em vui cả buổi' },
  { text: 'Nếu thấy hơi mệt một chút thì cứ dừng lại nghỉ ngơi nha em yêu, không sao đâu' },
  { text: 'Hôm nay là ngày cực kỳ hợp để bbi bắt đầu một thói quen mới thật dễ thương' },
  { text: 'Trúc Lam mang lại rất nhiều niềm vui cho mọi người xung quanh, hôm nay niềm vui sẽ quay lại với em' },
  { text: 'Một điều ước nho nhỏ của Chloe đang dần trở thành hiện thực từng chút một' },
  { text: 'Hôm nay Lam sẽ không phải chờ đợi lâu ở bất cứ đâu, mọi thứ đều suôn sẻ' },
  { text: 'Mong hôm nay em yêu ít phải suy nghĩ linh tinh, có nhiều thời gian làm những điều em thích' },
  { text: 'Bbi cứ thoải mái là chính mình nhé, vì phiên bản tự nhiên của em luôn đáng yêu nhất' },
  { text: 'Hôm nay Trúc Lam sẽ tình cờ bắt gặp một khoảnh khắc đẹp khiến em muốn lưu lại ngay' },
  { text: 'Nếu trong lòng Chloe đang có điều gì chưa vui, mong hôm nay em sẽ thấy nhẹ hơn một chút' },

  { text: 'Chúc Lam hôm nay đi đường luôn gặp đèn xanh và những cơn gió mát lành' },
  { text: 'Em yêu xứng đáng có một buổi tối thật chill sau khi hoàn thành xong việc hôm nay' },
  { text: 'Hôm nay bbi sẽ có thêm nhiều động lực mới để tiến gần hơn tới mục tiêu của mình' },
  { text: 'Trúc Lam nhớ dành vài phút ngắm bầu trời hôm nay nha, sẽ thấy dễ chịu lắm đó' },
  { text: 'Một bất ngờ ngọt ngào đang chờ Chloe ở cuối ngày hôm nay' },
  { text: 'Hôm nay Lam hãy thử tin vào trực giác của mình, em sẽ chọn đúng ngay lần đầu tiên' },
  { text: 'Dù ngoài kia có ồn ào thế nào, em yêu vẫn luôn có một góc nhỏ thật bình yên ở đây' },
  { text: 'Chúc bbi hôm nay làm việc gì cũng nhanh gọn, tâm trạng lúc nào cũng phơi phới' },
  { text: 'Trúc Lam ơi, hôm nay là một ngày rất đẹp để em tự thưởng cho mình một món đồ nhỏ xinh' },
  { text: 'Chloe cứ đi từng bước thôi nha, em không cần phải biết hết mọi chuyện phía trước mới được phép yên tâm' },

  { text: 'Hôm nay Lam sẽ tìm thấy niềm vui từ chính những điều quen thuộc hằng ngày' },
  { text: 'Em yêu hôm nay được phép lười biếng một xíu mà không cần phải áy náy đâu nha' },
  { text: 'Một bài hát hợp gu tình cờ vang lên hôm nay sẽ giúp bbi yêu đời hơn hẳn' },
  { text: 'Chúc Trúc Lam một ngày không vội vã, việc gì đến tay cũng xử lý gọn gàng' },
  { text: 'Hôm nay Chloe sẽ cảm nhận được rất rõ rằng mình luôn được quan tâm và trân trọng' },
  { text: 'Lam cứ vui vẻ theo cách của Lam nha, chỉ cần thấy em có một ngày dễ chịu là đã tốt lắm rồi' },
  { text: 'Hôm nay em yêu sẽ có một giấc ngủ trưa hoặc giấc ngủ tối thật sâu và ngon lành' },
  { text: 'Bbi đừng quên khen ngợi bản thân vào cuối ngày vì hôm nay em đã rất tuyệt vời rồi' },
  { text: 'Chúc Trúc Lam hôm nay mọi cuộc trò chuyện đều vui vẻ và mang lại nhiều tiếng cười' },
  { text: 'Một ngày mới thật rực rỡ đang mở ra trước mắt Chloe, tận hưởng trọn vẹn nha' },
  // --- 61 -> 80 ---
  { text: 'Sáng nay thức dậy với tâm trạng nhẹ nhõm nhé Lam, cả ngày sẽ trôi qua thật êm' },
  { text: 'Em yêu cứ bước từng bước nhỏ thôi, tốc độ nào cũng đang đưa em về phía trước' },
  { text: 'Hôm nay Trúc Lam sẽ gặp một chuyện nhỏ xíu nhưng đủ làm em tủm tỉm cả buổi' },
  { text: 'Bbi ơi, hôm nay nhớ dành cho mình vài phút không suy nghĩ gì hết nha' },
  { text: 'Một cơn gió mát và một tin vui bất ngờ đang đợi Chloe ở nửa sau của ngày' },
  { text: 'Hôm nay Lam sẽ thấy mình kiên nhẫn và bình tĩnh hơn mọi khi rất nhiều' },
  { text: 'Chúc em yêu hôm nay làm việc gì cũng vào guồng nhanh như chớp' },
  { text: 'Trúc Lam có nụ cười rất sáng, hôm nay nhớ cười thêm vài lần cho ngày thêm xinh nha' },
  { text: 'Hôm nay bbi sẽ tìm thấy món đồ hoặc thông tin em đang cần ngay lập tức' },
  { text: 'Chloe không cần phải gồng mình lên đâu, cứ nhẹ nhàng thôi mọi chuyện vẫn ổn' },
  { text: 'Một ly nước mát và một chút nắng đẹp sẽ nạp đầy năng lượng cho Lam hôm nay' },
  { text: 'Hôm nay em yêu sẽ nhận ra bản thân mình đã trưởng thành và giỏi giang thế nào' },
  { text: 'Chúc Trúc Lam hôm nay đi đâu cũng chọn được chỗ ngồi ưng ý nhất' },
  { text: 'Bbi cứ tin vào lựa chọn của mình hôm nay nha, xác suất đúng đang cực kỳ cao đó' },
  { text: 'Hôm nay là ngày đẹp để Chloe thử một món ăn hay thức uống mới mẻ' },
  { text: 'Mọi mệt mỏi của ngày hôm qua cứ để lại phía sau, hôm nay là trang mới của Lam' },
  { text: 'Em yêu nhớ ăn sáng đầy đủ để có sức tận hưởng những điều dễ thương hôm nay nha' },
  { text: 'Hôm nay Trúc Lam sẽ có cảm giác mọi người xung quanh đều dịu dàng với mình' },
  { text: 'Chúc bbi hôm nay không gặp bất kỳ sự cố vặt vãnh nào, từ sáng tới tối đều mượt mà' },
  { text: 'Chloe hôm nay mang theo nguồn năng lượng rất dễ chịu, ai ở gần cũng thấy vui' },

  // --- 81 -> 100 ---
  { text: 'Hôm nay Lam cứ thoải mái nói không với những điều làm em thấy mệt nhé' },
  { text: 'Một bản nhạc cũ bất ngờ vang lên hôm nay sẽ mang lại cho em yêu cảm giác thật ấm' },
  { text: 'Trúc Lam ơi, hôm nay nhớ khen chính mình một câu trước gương nha' },
  { text: 'Hôm nay bbi sẽ hoàn thành xong một việc đã ấp ủ từ lâu và thấy cực kỳ nhẹ nhõm' },
  { text: 'Chúc Chloe một ngày tràn ngập những điều ngọt ngào vừa đủ, không quá vội cũng không buồn chán' },
  { text: 'Hôm nay Lam sẽ bất ngờ nhận được sự giúp đỡ nhiệt tình từ một người rất dễ thương' },
  { text: 'Em yêu đừng tự tạo áp lực cho mình nữa nha, hôm nay cứ thả lỏng một chút đi' },
  { text: 'Một buổi chiều thật yên bình và gió nhẹ đang chờ đón Trúc Lam hôm nay' },
  { text: 'Bbi hôm nay sẽ thấy mọi con số hay mốc thời gian đều trùng hợp một cách may mắn' },
  { text: 'Hôm nay Chloe sẽ có một cuộc trò chuyện cực kỳ hợp gu và thoải mái' },
  { text: 'Chúc Lam hôm nay mua gì cũng chọn được món ưng ý ngay từ lần đầu tiên' },
  { text: 'Em yêu luôn có sức hút riêng rất dịu dàng, hôm nay cứ tự tin bước đi nha' },
  { text: 'Hôm nay Trúc Lam sẽ cảm thấy đầu óc cực kỳ minh mẫn và sáng suốt' },
  { text: 'Một điều nhỏ bé tưởng chừng bình thường hôm nay lại mang đến cho bbi niềm vui lớn' },
  { text: 'Chloe nhớ nghỉ mắt vài phút nếu phải nhìn màn hình lâu trong hôm nay nhé' },
  { text: 'Hôm nay Lam sẽ thấy thời gian trôi qua thật vừa vặn, làm gì cũng kịp lúc' },
  { text: 'Chúc em yêu hôm nay gặp toàn những ánh mắt thân thiện và lời nói dễ nghe' },
  { text: 'Trúc Lam cứ giữ nhịp độ của riêng mình thôi, không cần so sánh với ai cả' },
  { text: 'Hôm nay bbi sẽ có thêm một kỷ niệm nhỏ đáng nhớ để cất vào góc tim' },
  { text: 'Mọi lo toan vụn vặt hôm nay sẽ tự động tan biến khi Chloe mỉm cười' },

  // --- 101 -> 120 ---
  { text: 'Hôm nay Lam sẽ phát hiện ra một góc nhỏ hay một quán quen cực kỳ ưng ý' },
  { text: 'Em yêu hôm nay xứng đáng được thưởng một món tráng miệng thật ngon' },
  { text: 'Chúc Trúc Lam một ngày thật nhiều tiếng cười và không một chút muộn phiền' },
  { text: 'Bbi cứ yên tâm nhé, những việc em đang lo lắng sẽ sớm có kết quả tốt đẹp thôi' },
  { text: 'Hôm nay Chloe sẽ thấy mình tràn đầy cảm hứng để sắp xếp lại góc nhỏ yêu thích' },
  { text: 'Một tin tốt lành liên quan đến việc em quan tâm sẽ sớm gõ cửa Lam hôm nay' },
  { text: 'Em yêu nhớ giữ ấm hoặc che nắng cẩn thận tùy thời tiết hôm nay nha' },
  { text: 'Hôm nay Trúc Lam sẽ nhận được một cử chỉ quan tâm nhỏ nhưng siêu ấm lòng' },
  { text: 'Chúc bbi hôm nay tay chân khéo léo, làm gì cũng đẹp và gọn gàng bất ngờ' },
  { text: 'Chloe ơi, hôm nay là ngày tuyệt vời để mặc bộ đồ em thấy thoải mái nhất' },
  { text: 'Hôm nay Lam sẽ không phải bận tâm vì những chuyện không đáng, lòng nhẹ như mây' },
  { text: 'Một ý tưởng dễ thương sẽ giúp ngày hôm nay của em yêu trở nên thú vị hơn hẳn' },
  { text: 'Trúc Lam cứ tin rằng mọi điều tốt đẹp đang kiên nhẫn xếp hàng chờ đến lượt em' },
  { text: 'Hôm nay bbi sẽ có một bữa ăn thật ngon miệng và tròn vị' },
  { text: 'Chúc Chloe hôm nay đi ngủ sớm được một chút để ngày mai lại rạng rỡ hơn nữa' },
  { text: 'Hôm nay Lam sẽ thấy bản thân giải quyết vấn đề nhanh gọn hơn tưởng tượng' },
  { text: 'Em yêu đừng quên hít một hơi thật sâu mỗi khi thấy hơi vội trong hôm nay nhé' },
  { text: 'Một lời hỏi thăm bất ngờ hôm nay sẽ làm Trúc Lam thấy vui suốt cả chiều' },
  { text: 'Bbi hôm nay sẽ gặp nhiều may mắn khi làm những việc liên quan đến sáng tạo' },
  { text: 'Hôm nay Chloe chỉ cần làm tốt phần của mình thôi, còn lại cứ để vận may lo' },

  // --- 121 -> 140 ---
  { text: 'Chúc Lam hôm nay có một buổi sáng thật thong thả và không bị trễ giờ' },
  { text: 'Em yêu hôm nay trông rất có sức sống, cứ giữ tinh thần này cả ngày nha' },
  { text: 'Hôm nay Trúc Lam sẽ tình cờ đọc hoặc nghe được một câu nói cực kỳ đúng tâm trạng' },
  { text: 'Bbi ơi, hôm nay có thể tự thưởng cho mình thêm 15 phút nằm ườn nghỉ ngơi đó' },
  { text: 'Một khoản tiết kiệm nhỏ hoặc món hời bất ngờ sẽ tìm đến Chloe hôm nay' },
  { text: 'Hôm nay Lam sẽ thấy mọi việc xung quanh diễn ra đúng theo nhịp điệu em muốn' },
  { text: 'Em yêu cứ dịu dàng với chính mình trước nha, vì em xứng đáng được nâng niu nhất' },
  { text: 'Chúc Trúc Lam hôm nay không bị ai làm phiền lúc đang cần tập trung' },
  { text: 'Hôm nay bbi sẽ thấy bầu trời đẹp hơn mọi ngày một chút, nhớ ngẩng lên nhìn nha' },
  { text: 'Chloe hôm nay sẽ ghi điểm tuyệt đối nhờ sự tinh tế và chu đáo của mình' },
  { text: 'Một chút ngọt ngào vào giữa buổi sẽ giúp Lam lấy lại 100% năng lượng ngay lập tức' },
  { text: 'Hôm nay em yêu sẽ nhận ra có rất nhiều điều nhỏ bé đáng để mỉm cười' },
  { text: 'Trúc Lam cứ mạnh dạn thử cách làm mới hôm nay nhé, kết quả sẽ rất bất ngờ' },
  { text: 'Chúc bbi hôm nay mọi chuyến đi đều an toàn, êm ái và nhanh chóng' },
  { text: 'Hôm nay Chloe sẽ cảm thấy cực kỳ hài lòng khi nhìn lại những gì mình đã làm được' },
  { text: 'Lam ơi, hôm nay đừng suy nghĩ quá nhiều về chuyện chưa xảy ra nha, cứ vui hiện tại đã' },
  { text: 'Một mùi hương dễ chịu tình cờ lướt qua hôm nay sẽ làm tâm trạng em yêu tốt lên hẳn' },
  { text: 'Hôm nay Trúc Lam sẽ có những phút giây thật thư giãn bên những điều em yêu thích' },
  { text: 'Bbi hôm nay mang theo may mắn nhỏ trong từng cuộc gặp gỡ, cứ tự tin giao tiếp nha' },
  { text: 'Chúc Chloe một ngày nhẹ nhàng như gió sớm và ngọt ngào như ly trà đào' },

  // --- 141 -> 160 ---
  { text: 'Hôm nay Lam sẽ bất ngờ nhớ ra một kỷ niệm đẹp khiến lòng thấy ấm áp lạ thường' },
  { text: 'Em yêu cứ giữ nụ cười hiền này nhé, nó là bùa may mắn mạnh nhất của em đó' },
  { text: 'Hôm nay Trúc Lam sẽ thấy công việc hay bài vở bỗng dưng dễ thở hơn hẳn' },
  { text: 'Bbi nhớ dành chút thời gian vươn vai giãn cơ trong hôm nay cho đỡ mỏi nha' },
  { text: 'Một điều bất ngờ nhỏ từ người thân hoặc bạn bè sẽ làm Chloe cười tít mắt hôm nay' },
  { text: 'Hôm nay Lam sẽ chọn đúng bộ đồ khiến em thấy tự tin và thoải mái nhất cả ngày' },
  { text: 'Chúc em yêu hôm nay không bị cơn buồn ngủ buổi chiều làm khó chút nào' },
  { text: 'Trúc Lam hôm nay có trực giác rất nhạy, cứ lắng nghe cảm giác đầu tiên của mình nha' },
  { text: 'Hôm nay bbi sẽ tìm thấy niềm vui từ việc chăm chút cho những điều nhỏ xíu xung quanh' },
  { text: 'Chloe ơi, hôm nay là ngày cực kỳ tốt để gửi đi một lời nhắn dễ thương cho ai đó' },
  { text: 'Hôm nay Lam sẽ thấy mọi người xung quanh dễ tính và hợp tác hơn bình thường' },
  { text: 'Em yêu đừng quên tự khen mình vì đã luôn cố gắng mỗi ngày nha' },
  { text: 'Chúc Trúc Lam hôm nay gặp được đúng thứ em đang tìm kiếm bấy lâu' },
  { text: 'Hôm nay bbi sẽ có một khoảng thời gian riêng tư thật yên tĩnh và chất lượng' },
  { text: 'Một tin nhắn ngắn gọn nhưng ấm áp sẽ làm buổi tối của Chloe trở nên trọn vẹn' },
  { text: 'Hôm nay Lam cứ đi chậm lại một nhịp, em sẽ thấy nhiều điều thú vị bị bỏ lỡ trước đó' },
  { text: 'Em yêu hôm nay sẽ có cảm giác mọi thứ đều đang ủng hộ mình một cách âm thầm' },
  { text: 'Hôm nay Trúc Lam sẽ xử lý êm đẹp một việc tưởng chừng khá rắc rối' },
  { text: 'Chúc bbi hôm nay ăn vặt cũng thấy ngon mà ăn bữa chính cũng thấy tròn vị' },
  { text: 'Chuyện cũ nếu có chợt làm Chloe buồn thì cũng không sao, em cứ cho mình thời gian nha' },

  // --- 161 -> 180 ---
  { text: 'Hôm nay Lam sẽ nhận được một gợi ý hay ho giúp mọi việc trở nên đơn giản hơn nhiều' },
  { text: 'Em yêu hôm nay rất xứng đáng có một buổi chiều không phải vội vàng chạy deadline' },
  { text: 'Hôm nay Trúc Lam sẽ cảm thấy cơ thể khỏe khoắn và tràn đầy sức sống' },
  { text: 'Bbi ơi, hôm nay cứ mặc kệ mấy chuyện lặt vặt đi, tập trung vào điều làm em vui thôi' },
  { text: 'Chúc Chloe hôm nay bước chân ra cửa là gặp ngay chuyện thuận lợi' },
  { text: 'Hôm nay Lam sẽ có một cuộc trò chuyện đầy tiếng cười giúp xua tan hết căng thẳng' },
  { text: 'Em yêu nhớ uống một ngụm nước ấm vào buổi sáng để bắt đầu ngày mới thật dịu nha' },
  { text: 'Hôm nay Trúc Lam sẽ thấy mình học hỏi hoặc tiếp thu điều mới cực kỳ nhanh' },
  { text: 'Một món đồ nhỏ xinh bị quên lãng sẽ bất ngờ mang lại niềm vui cho bbi hôm nay' },
  { text: 'Chloe hôm nay sẽ tỏa ra sự dễ thương tự nhiên khiến ai cũng muốn đối xử thật tốt' },
  { text: 'Hôm nay Lam sẽ không phải đắn đo quá lâu, mọi quyết định đều đến rất nhẹ nhàng' },
  { text: 'Mong em yêu có được một khoảng thời gian thật riêng tư, không ai hối, không việc gì phải vội' },
  { text: 'Hôm nay Trúc Lam sẽ thấy thời tiết như đang chiều lòng lịch trình của em vậy' },
  { text: 'Bbi cứ thoải mái mơ mộng một chút hôm nay nha, biết đâu lại nảy ra ý tưởng cực hay' },
  { text: 'Hôm nay Chloe sẽ cảm nhận được sự ấm áp từ những điều giản dị nhất' },
  { text: 'Lam ơi, hôm nay nếu có chút lúng túng thì cứ cười xòa lên nha, mọi thứ đều dễ thương hết' },
  { text: 'Hôm nay em yêu sẽ hoàn thành mục tiêu trong ngày sớm hơn dự kiến một chút' },
  { text: 'Chúc Trúc Lam hôm nay luôn giữ được trái tim ấm áp và cái đầu thật tỉnh táo' },
  { text: 'Hôm nay bbi sẽ có thêm một lý do mới để yêu thích cuộc sống hằng ngày của mình' },
  { text: 'Chloe hôm nay cứ sống chậm rãi và tận hưởng từng giờ trôi qua nhé' },

  // --- 181 -> 200 ---
  { text: 'Hôm nay Lam sẽ thấy những nỗ lực nhỏ bé mỗi ngày của mình thực sự có ý nghĩa' },
  { text: 'Em yêu hôm nay sẽ gặp một chút may mắn bất ngờ trong lúc di chuyển hoặc chờ đợi' },
  { text: 'Hôm nay Trúc Lam sẽ có cảm giác rất an tâm và vững vàng trong lòng' },
  { text: 'Chúc bbi hôm nay nhận được thật nhiều năng lượng tích cực từ mọi phía' },
  { text: 'Chloe ơi, hôm nay nhớ dành cho mình một lời khen thật ngọt ngào nha' },
  { text: 'Hôm nay Lam sẽ thấy bản thân mình khéo léo và tinh ý hơn bao giờ hết' },
  { text: 'Một buổi tối thật ấm cúng và không lo âu đang đợi em yêu ở cuối ngày hôm nay' },
  { text: 'Hôm nay Trúc Lam sẽ tình cờ tìm thấy một bài hát nghe đi nghe lại không chán' },
  { text: 'Bbi hôm nay sẽ thấy mọi rắc rối nhỏ đều tự động hóa giải một cách êm đẹp' },
  { text: 'Chúc Chloe hôm nay ăn ngon, ngủ kỹ và luôn giữ được vẻ rạng rỡ đáng yêu' },
  { text: 'Hôm nay Lam sẽ có một phút giây bất ngờ thấy lòng mình thật nhẹ nhõm' },
  { text: 'Em yêu cứ giữ lại một chút hy vọng nha, biết đâu hôm nay lại có chuyện nhỏ xíu làm em vui' },
  { text: 'Hôm nay Trúc Lam sẽ làm tốt hơn mong đợi ở việc em đang hơi hồi hộp' },
  { text: 'Bbi hôm nay không cần phải vội vã theo nhịp của ai hết, cứ đi theo cách của em thôi' },
  { text: 'Hôm nay Chloe sẽ gặp được một điều dễ thương làm em muốn kể lại ngay lập tức' },
  { text: 'Mong ngày của Lam được góp lại từ nhiều điều dễ thương: một bữa ăn ngon, vài câu chuyện vui và một buổi tối bình yên' },
  { text: 'Em yêu hôm nay sẽ cảm thấy được yêu thương và che chở theo cách thật dịu dàng' },
  { text: 'Hôm nay Trúc Lam sẽ thấy mọi kế hoạch trong ngày khớp nhau một cách kỳ diệu' },
  { text: 'Bbi ơi, hôm nay cứ thả lỏng vai ra và mỉm cười thật tươi với ngày mới nhé' },
  { text: 'Hôm nay Chloe sẽ kết thúc một ngày với cảm giác bình yên và đầy biết ơn' },

  // --- 201 -> 220 ---
  { text: 'Hôm nay Lam sẽ thấy mình có thêm nhiều kiên nhẫn để chờ đợi những điều xứng đáng' },
  { text: 'Em yêu hôm nay cứ tự tin thể hiện ý kiến của mình nha, mọi người sẽ rất lắng nghe đó' },
  { text: 'Hôm nay Trúc Lam sẽ có một bữa trưa thật ngon giúp nạp lại năng lượng cả buổi chiều' },
  { text: 'Mong hôm nay bbi không phải nghe những điều khó chịu, chỉ gặp người dễ thương và chuyện khiến em vui thôi' },
  { text: 'Biết đâu hôm nay Chloe lại gặp một điều gì đó làm em nhớ rằng những sở thích bé xíu của mình vẫn luôn đáng yêu' },
  { text: 'Hôm nay Lam sẽ thấy công việc trôi chảy bất ngờ, không bị ngắt quãng giữa chừng' },
  { text: 'Em yêu đừng ngại nhờ giúp đỡ nếu cần hôm nay nha, ai cũng sẵn lòng hỗ trợ em đó' },
  { text: 'Hôm nay Trúc Lam sẽ có một góc nhìn mới mẻ giúp mọi chuyện trở nên đơn giản hơn' },
  { text: 'Bbi ơi, hôm nay là ngày rất hợp để thưởng thức một món ngọt nhỏ vào giữa chiều' },
  { text: 'Chúc Chloe hôm nay luôn giữ được sự dịu dàng nhưng vẫn thật bản lĩnh' },
  { text: 'Hôm nay Lam sẽ tình cờ bắt gặp màu sắc yêu thích của mình ở khắp nơi' },
  { text: 'Em yêu hôm nay sẽ có một giấc ngủ cực kỳ ngon và mơ thấy những điều thật đẹp' },
  { text: 'Hôm nay Trúc Lam sẽ thấy bản thân mình làm chủ thời gian cực kỳ tốt' },
  { text: 'Bbi hôm nay sẽ nhận được một lời cảm ơn chân thành làm em thấy ấm lòng' },
  { text: 'Hôm nay Chloe sẽ thấy tâm trạng mình ổn định và dễ chịu từ sáng đến tối' },
  { text: 'Chúc Lam hôm nay làm việc gì cũng gặp đúng người, đúng thời điểm' },
  { text: 'Em yêu hôm nay cứ sống thật thoải mái, không cần phải chiều lòng tất cả mọi người đâu' },
  { text: 'Hôm nay Trúc Lam sẽ cảm thấy mình thật may mắn vì những điều giản dị đang có' },
  { text: 'Bbi hôm nay sẽ có một khoảnh khắc cười sảng khoái quên hết mọi mệt mỏi' },
  { text: 'Chloe ơi, hôm nay bầu trời rất đẹp và em cũng vậy, cứ tự tin tỏa sáng nha' },

  // --- 221 -> 240 ---
  { text: 'Hôm nay Lam sẽ thấy những việc từng làm em ngại giờ lại trở nên rất dễ dàng' },
  { text: 'Em yêu hôm nay sẽ có thêm một ý tưởng nhỏ giúp cuộc sống hằng ngày gọn gàng hơn' },
  { text: 'Hôm nay Trúc Lam sẽ được tận hưởng một khoảng lặng thật dễ chịu giữa ngày bận rộn' },
  { text: 'Chúc bbi hôm nay đi đâu cũng có người nhường đường và giữ cửa cho em' },
  { text: 'Chloe hôm nay sẽ thấy mình tràn đầy sự tò mò thú vị với những điều xung quanh' },
  { text: 'Hôm nay Lam sẽ nhận ra chỉ cần thay đổi một chút góc nhìn là mọi thứ đã tươi sáng hơn' },
  { text: 'Em yêu nhớ chăm sóc đôi tay và làn da của mình một chút trong hôm nay nhé' },
  { text: 'Hôm nay Trúc Lam sẽ có một cuộc gặp gỡ ngắn nhưng mang lại rất nhiều năng lượng tốt' },
  { text: 'Bbi hôm nay cứ thoải mái tận hưởng niềm vui nhỏ mà không cần nghĩ ngợi gì thêm nha' },
  { text: 'Chúc Chloe hôm nay mọi mong ước nhỏ bé đều được vũ trụ lắng nghe' },
  { text: 'Hôm nay Lam sẽ thấy mình nói chuyện cực kỳ duyên dáng và dễ mến' },
  { text: 'Em yêu hôm nay sẽ có cảm giác mọi thứ đang dần vào đúng vị trí của nó' },
  { text: 'Hôm nay Trúc Lam sẽ bất ngờ tìm thấy cảm hứng từ một điều rất đỗi đời thường' },
  { text: 'Bbi ơi, hôm nay nhớ ăn thêm chút trái cây tươi cho cơ thể thật khỏe nha' },
  { text: 'Hôm nay Chloe sẽ không bị những chuyện nhỏ nhặt làm ảnh hưởng đến tâm trạng tốt' },
  { text: 'Chúc Lam hôm nay có thật nhiều khoảnh khắc đáng yêu để lưu giữ trong trí nhớ' },
  { text: 'Em yêu hôm nay sẽ thấy mình mạnh mẽ và dịu dàng cùng một lúc' },
  { text: 'Hôm nay Trúc Lam sẽ nhận được một tín hiệu vui cho kế hoạch sắp tới của em' },
  { text: 'Bbi hôm nay sẽ có một buổi chiều trôi qua thật êm đềm và dễ chịu' },
  { text: 'Chloe hôm nay cứ mỉm cười thật nhiều nhé, may mắn rất thích những người hay cười' },

  // --- 241 -> 260 ---
  { text: 'Hôm nay Lam sẽ thấy mình có đủ thời gian cho cả công việc lẫn nghỉ ngơi' },
  { text: 'Em yêu hôm nay cứ yên tâm nhé, mọi chuyện rồi sẽ đều có cách giải quyết êm đẹp' },
  { text: 'Hôm nay Trúc Lam sẽ cảm nhận được sự tươi mới ngay từ những việc quen thuộc nhất' },
  { text: 'Chúc bbi hôm nay gặp được những điều tử tế nhỏ bé trên mọi nẻo đường' },
  { text: 'Chloe hôm nay sẽ có một khoảnh khắc tự hào nho nhỏ về chính bản thân mình' },
  { text: 'Hôm nay Lam sẽ thấy lòng mình thật rộng mở và sẵn sàng đón nhận niềm vui mới' },
  { text: 'Em yêu hôm nay nhớ lắng nghe cơ thể mình nhé, đói thì ăn mà mệt thì nghỉ ngay nha' },
  { text: 'Hôm nay Trúc Lam sẽ có một ngày thật nhiều màu sắc tươi sáng và dịu mắt' },
  { text: 'Bbi hôm nay sẽ bất ngờ nhận ra mình đã vượt qua được điều từng nghĩ là khó' },
  { text: 'Mong Chloe hôm nay được ở cạnh những người khiến em thấy thoải mái, được lắng nghe và được là chính mình' },
  { text: 'Hôm nay Lam sẽ tình cờ nghe được một lời khuyên hoặc chia sẻ cực kỳ hữu ích' },
  { text: 'Em yêu hôm nay cứ để mọi thứ diễn ra tự nhiên nhất, điều tốt đẹp sẽ tự tìm tới' },
  { text: 'Hôm nay Trúc Lam sẽ thấy mình thật có duyên với những món ăn ngon' },
  { text: 'Bbi ơi, hôm nay là một ngày rất thích hợp để làm điều gì đó khiến em thấy vui' },
  { text: 'Nếu hôm nay Chloe vẫn còn lo lắng thì cũng không sao nha, mong em sẽ có ai đó để tâm sự và thấy lòng nhẹ hơn' },
  { text: 'Chúc Lam hôm nay luôn giữ được trái tim nhẹ tênh và ánh mắt lấp lánh' },
  { text: 'Đôi khi chỉ cần một buổi chiều yên ắng, một món em thích và không phải vội đi đâu cũng đủ vui rồi em yêu ha' },
  { text: 'Hôm nay Trúc Lam sẽ có thêm thật nhiều niềm tin vào chặng đường phía trước' },
  { text: 'Mong cuối ngày bbi có thể mỉm cười một chút và tự nhủ: hôm nay mình đã làm tốt rồi' },
  { text: 'Chúc Chloe hôm nay có một ngày dễ chịu nha, nhớ ăn ngon, nghỉ ngơi đủ và đừng quên thương bản thân một chút' },

];
const LOCAL_FORTUNE_KEY = 'hello-kitty-daily-fortune'
const DAILY_FORTUNE_UPDATED_EVENT = 'daily-fortune-updated'
const LOCAL_EGG_SELECTION_KEY = 'hello-kitty-daily-egg-selection'
const LOCAL_EGG_PROGRESS_KEY = 'hello-kitty-daily-egg-progress-v1'
const EGG_NUMBERS = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
] as const
const VN_TIME_OFFSET_MS = 7 * 60 * 60 * 1000
const EGG_SLOT_HOURS = [0, 9, 15, 18, 22] as const
const HAPTIC_PATTERNS: Record<number, number[]> = {
  1: [35, 30, 35],
  2: [55, 35, 65],
  3: [80, 35, 80, 35, 130],
}

type EggNumber = (typeof EGG_NUMBERS)[number]
type EggSlot = (typeof EGG_SLOT_HOURS)[number]

interface EggSlotInfo {
  date: string
  slot: EggSlot
}

interface DailyEggSelection {
  date: string
  eggNumber: EggNumber
  remaining: EggNumber[]
}

interface DailyEggProgress {
  date: string
  slot: EggSlot
  fortune: DailyFortune
}

function getCurrentEggSlot(nowMs = Date.now()): EggSlotInfo {
  const vnNow = new Date(nowMs + VN_TIME_OFFSET_MS)
  const hour = vnNow.getUTCHours()
  let slot: EggSlot = 0
  for (const start of EGG_SLOT_HOURS) {
    if (hour >= start) slot = start
  }
  return { date: vnNow.toISOString().slice(0, 10), slot }
}

function getSlotKey(info: EggSlotInfo): string {
  return `${info.date}-${String(info.slot).padStart(2, '0')}`
}

function isCurrentEggSlot(date: string, slot: EggSlot): boolean {
  const current = getCurrentEggSlot()
  return current.date === date && current.slot === slot
}

function getEggSlotLabel(slot: EggSlot): string {
  return `${slot}h`
}

function isEggSlot(value: unknown): value is EggSlot {
  return (
    typeof value === 'number' &&
    EGG_SLOT_HOURS.some((slot) => slot === value)
  )
}

function getMillisecondsUntilNextReset(nowMs = Date.now()): number {
  const vnNow = new Date(nowMs + VN_TIME_OFFSET_MS)
  const nextSlotHour = EGG_SLOT_HOURS.find((hour) => hour > vnNow.getUTCHours())
  const nextSlotUtcMs =
    Date.UTC(
      vnNow.getUTCFullYear(),
      vnNow.getUTCMonth(),
      vnNow.getUTCDate() + (nextSlotHour === undefined ? 1 : 0),
      nextSlotHour ?? EGG_SLOT_HOURS[0],
      0,
      0,
      0,
    ) - VN_TIME_OFFSET_MS

  return Math.max(500, nextSlotUtcMs - nowMs + 500)
}

function readDailyEggProgress(
  date: string,
  slot: EggSlot,
): DailyEggProgress | null {
  try {
    const stored = window.localStorage.getItem(LOCAL_EGG_PROGRESS_KEY)
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return null
    const matching = parsed.find(
      (item): item is DailyEggProgress =>
        Boolean(
          item &&
            typeof item === 'object' &&
            'date' in item &&
            item.date === date &&
            'slot' in item &&
            item.slot === slot &&
            'fortune' in item &&
            isDailyFortune(item.fortune),
        ),
    )
    return matching ?? null
  } catch (error) {
    console.error('Không thể đọc lượt lắc trứng đã lưu:', error)
    return null
  }
}

function saveDailyEggProgress(progress: DailyEggProgress): boolean {
  try {
    const stored = window.localStorage.getItem(LOCAL_EGG_PROGRESS_KEY)
    const parsed: unknown = stored ? JSON.parse(stored) : []
    const entries = Array.isArray(parsed)
      ? parsed.filter(
          (item): item is DailyEggProgress =>
            Boolean(
              item &&
                typeof item === 'object' &&
                'date' in item &&
                typeof item.date === 'string' &&
                'slot' in item &&
                isEggSlot(item.slot) &&
                'fortune' in item &&
                isDailyFortune(item.fortune),
            ),
        )
      : []
    const next = entries.filter(
      (entry) => entry.date !== progress.date || entry.slot !== progress.slot,
    )
    const currentDate = getCurrentEggSlot().date
    const retained = next.filter(
      (entry) => entry.date === currentDate || entry.date === progress.date,
    )
    retained.push(progress)
    window.localStorage.setItem(
      LOCAL_EGG_PROGRESS_KEY,
      JSON.stringify(retained),
    )
    return true
  } catch (error) {
    console.error('Không thể lưu lượt lắc trứng:', error)
    return false
  }
}

function isEggNumber(value: unknown): value is EggNumber {
  return typeof value === 'number' && EGG_NUMBERS.includes(value as EggNumber)
}

function isDailyEggSelection(value: unknown): value is DailyEggSelection {
  if (!value || typeof value !== 'object') return false
  const selection = value as Record<string, unknown>
  return (
    typeof selection.date === 'string' &&
    isEggNumber(selection.eggNumber) &&
    Array.isArray(selection.remaining) &&
    selection.remaining.every(isEggNumber) &&
    new Set(selection.remaining).size === selection.remaining.length
  )
}

function getDailyEggImage(slotInfo = getCurrentEggSlot()): string {
  const slotKey = getSlotKey(slotInfo)
  let previousSelection: DailyEggSelection | null = null

  try {
    const stored = window.localStorage.getItem(LOCAL_EGG_SELECTION_KEY)
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (isDailyEggSelection(parsed)) previousSelection = parsed
    }
  } catch (error) {
    console.error('Không thể đọc lịch sử ảnh trứng:', error)
  }

  if (previousSelection?.date === slotKey) {
    return `/assets/kitty-egg-${previousSelection.eggNumber}.webp`
  }

  let remaining = previousSelection?.remaining ?? [...EGG_NUMBERS]
  if (remaining.length === 0) remaining = [...EGG_NUMBERS]

  let candidates = remaining.filter(
    (eggNumber) => eggNumber !== previousSelection?.eggNumber,
  )
  if (candidates.length === 0) candidates = remaining

  const eggNumber = candidates[Math.floor(Math.random() * candidates.length)]
  const selection: DailyEggSelection = {
    date: slotKey,
    eggNumber,
    remaining: remaining.filter((remainingEgg) => remainingEgg !== eggNumber),
  }

  try {
    window.localStorage.setItem(
      LOCAL_EGG_SELECTION_KEY,
      JSON.stringify(selection),
    )
  } catch (error) {
    console.error('Không thể lưu lịch sử ảnh trứng:', error)
  }

  return `/assets/kitty-egg-${eggNumber}.webp`
}

function isDailyFortune(value: unknown): value is DailyFortune {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return (
    typeof row.fortune_date === 'string' &&
    typeof row.fortune_text === 'string'
  )
}

function saveLocalFortune(fortune: DailyFortune): boolean {
  try {
    window.localStorage.setItem(LOCAL_FORTUNE_KEY, JSON.stringify(fortune))
    return true
  } catch (error) {
    console.error('Không thể lưu lời chúc trên thiết bị:', error)
    return false
  }
}

function notifyDailyFortuneUpdated(): void {
  window.dispatchEvent(new Event(DAILY_FORTUNE_UPDATED_EVENT))
}

export function DailyEggModal() {
  const [slotInfo, setSlotInfo] = useState<EggSlotInfo>(() =>
    getCurrentEggSlot(),
  )
  const [eggImage, setEggImage] = useState(() =>
    getDailyEggImage(),
  )
  const [isOpen, setIsOpen] = useState(false)
  const [todayFortune, setTodayFortune] = useState<DailyFortune | null>(null)
  const [hasUnopenedToday, setHasUnopenedToday] = useState(false)
  const [shakeCount, setShakeCount] = useState(0)
  const [isWobbling, setIsWobbling] = useState(false)
  const [motionEnabled, setMotionEnabled] = useState(false)
  const [isRevealing, setIsRevealing] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  const activeSlotKeyRef = useRef(getSlotKey(slotInfo))
  const shakeCountRef = useRef(0)
  const lastShakeTimeRef = useRef(0)
  const isOpeningRef = useRef(false)
  const wobbleTimerRef = useRef<number | null>(null)
  const hapticLabelRef = useRef<HTMLLabelElement | null>(null)

  useEffect(() => {
    let cancelled = false
    let openTimer: number | null = null
    let resetTimer: number | null = null

    async function checkSlot(target: EggSlotInfo) {
      const { date, slot } = target
      let existingFortune: DailyFortune | null = null
      if (supabase) {
        const { data, error } = await supabase
          .from('daily_fortunes')
          .select('fortune_date, slot_hour, fortune_text')
          .eq('fortune_date', date)
          .eq('slot_hour', slot)
          .maybeSingle()

        if (error) {
          console.error('Không thể tải lời chúc lượt hiện tại:', error)
          setStatusMessage('Không đồng bộ được lời chúc với Supabase.')
        } else if (isDailyFortune(data)) {
          existingFortune = data
        }
      } else {
        setStatusMessage('Lời chúc chỉ được lưu trên thiết bị này.')
      }

      if (!existingFortune) {
        const savedProgress = readDailyEggProgress(date, slot)
        if (savedProgress) existingFortune = savedProgress.fortune
      }

      if (cancelled || !isCurrentEggSlot(date, slot)) return

      if (existingFortune) {
        saveDailyEggProgress({ date, slot, fortune: existingFortune })
        saveLocalFortune(existingFortune)
        setTodayFortune(existingFortune)
        setHasUnopenedToday(false)
        notifyDailyFortuneUpdated()
        return
      }

      setHasUnopenedToday(true)
      openTimer = window.setTimeout(() => {
        if (!cancelled && isCurrentEggSlot(date, slot)) setIsOpen(true)
      }, 1200)
    }

    function checkSlotSafely(target: EggSlotInfo) {
      void checkSlot(target).catch((error: unknown) => {
        console.error('Không thể kiểm tra lời chúc lượt hiện tại:', error)
        if (!cancelled && isCurrentEggSlot(target.date, target.slot)) {
          setStatusMessage(
            'Không thể tải lời chúc. Cậu vẫn có thể mở trứng thử nhé.',
          )
          setHasUnopenedToday(true)
          openTimer = window.setTimeout(() => {
            if (
              !cancelled &&
              isCurrentEggSlot(target.date, target.slot)
            ) {
              setIsOpen(true)
            }
          }, 1200)
        }
      })
    }

    function resetForSlot(nextSlot: EggSlotInfo) {
      activeSlotKeyRef.current = getSlotKey(nextSlot)
      if (openTimer !== null) {
        window.clearTimeout(openTimer)
        openTimer = null
      }
      if (wobbleTimerRef.current !== null) {
        window.clearTimeout(wobbleTimerRef.current)
        wobbleTimerRef.current = null
      }

      setSlotInfo(nextSlot)
      setTodayFortune(null)
      setHasUnopenedToday(false)
      setShakeCount(0)
      shakeCountRef.current = 0
      lastShakeTimeRef.current = 0
      setIsWobbling(false)
      isOpeningRef.current = false
      setIsRevealing(false)
      setStatusMessage('')
      setEggImage(getDailyEggImage(nextSlot))
      checkSlotSafely(nextSlot)
    }

    function scheduleNextReset() {
      if (resetTimer !== null) window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        if (cancelled) return
        const nextSlot = getCurrentEggSlot()
        if (getSlotKey(nextSlot) !== activeSlotKeyRef.current) {
          resetForSlot(nextSlot)
        }
        scheduleNextReset()
      }, getMillisecondsUntilNextReset())
    }

    function handleResume() {
      if (cancelled || document.visibilityState === 'hidden') return
      const current = getCurrentEggSlot()
      if (getSlotKey(current) !== activeSlotKeyRef.current) {
        resetForSlot(current)
      }
      scheduleNextReset()
    }

    const initialSlot = getCurrentEggSlot()
    activeSlotKeyRef.current = getSlotKey(initialSlot)
    setSlotInfo(initialSlot)
    checkSlotSafely(initialSlot)
    scheduleNextReset()

    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('focus', handleResume)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('focus', handleResume)
      if (openTimer !== null) window.clearTimeout(openTimer)
      if (resetTimer !== null) window.clearTimeout(resetTimer)
      if (wobbleTimerRef.current !== null) {
        window.clearTimeout(wobbleTimerRef.current)
      }
    }
  }, [])

  const revealFortune = useCallback(async () => {
    if (isOpeningRef.current) return
    isOpeningRef.current = true
    setIsRevealing(true)
    const { date, slot } = getCurrentEggSlot()
    await new Promise<void>((resolve) => window.setTimeout(resolve, 420))

    const picked = FORTUNE_POOL[Math.floor(Math.random() * FORTUNE_POOL.length)]
    let fortune: DailyFortune = {
      fortune_date: date,
      slot_hour: slot,
      fortune_text: picked.text,
    }

    try {
      let savedRemotely = false
      if (supabase) {
        const { data, error } = await supabase
          .from('daily_fortunes')
          .upsert(
            {
              fortune_date: date,
              slot_hour: slot,
              fortune_text: picked.text,
              lucky_item: '',
            },
            { onConflict: 'fortune_date,slot_hour' },
          )
          .select('fortune_date, slot_hour, fortune_text')
          .single()

        if (error) {
          console.error('Không thể lưu lời chúc lên Supabase:', error)
        } else if (isDailyFortune(data)) {
          fortune = data
          savedRemotely = true
        } else {
          console.error('Supabase không trả về lời chúc hợp lệ.')
        }
      }

      const progressSaved = saveDailyEggProgress({ date, slot, fortune })
      const savedLocally = saveLocalFortune(fortune)
      if (!savedRemotely) {
        setStatusMessage(
          progressSaved && savedLocally
            ? 'Lời chúc đã lưu trên thiết bị này, chưa đồng bộ với Supabase.'
            : 'Không lưu được lượt lắc. Nội dung chỉ còn trong phiên hiện tại.',
        )
      } else {
        setStatusMessage(
          progressSaved
            ? ''
            : 'Không lưu được lượt lắc. Nội dung chỉ còn trong phiên hiện tại.',
        )
      }

      notifyDailyFortuneUpdated()
      if (isCurrentEggSlot(date, slot)) {
        setTodayFortune(fortune)
        setHasUnopenedToday(false)
      } else {
        setIsOpen(false)
      }
    } catch (error) {
      console.error('Không thể mở trứng may mắn:', error)
      saveDailyEggProgress({ date, slot, fortune })
      const savedLocally = saveLocalFortune(fortune)
      notifyDailyFortuneUpdated()
      setStatusMessage(
        savedLocally
          ? 'Lời chúc đã lưu trên thiết bị này, chưa đồng bộ với Supabase.'
          : 'Không thể lưu lượt lắc. Nội dung chỉ còn trong phiên hiện tại.',
      )
      if (isCurrentEggSlot(date, slot)) {
        setTodayFortune(fortune)
        setHasUnopenedToday(false)
      } else {
        setIsOpen(false)
      }
    } finally {
      setIsRevealing(false)
    }
  }, [])

  const triggerDeviceHaptic = useCallback((level: number) => {
    // Android: rung tăng dần theo nấc nứt 1 -> 2 -> 3
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(HAPTIC_PATTERNS[level] ?? [40, 30, 40])
    }

    // iPhone (iOS 17.4+ Safari / PWA): gọi Taptic Engine qua native switch
    hapticLabelRef.current?.click()
  }, [])

  const triggerShakeStep = useCallback(
    (skipHaptic = false) => {
      if (todayFortune || isRevealing || isOpeningRef.current) {
        return
      }

      const now = Date.now()
      if (now - lastShakeTimeRef.current < 450) return
      lastShakeTimeRef.current = now

      shakeCountRef.current += 1
      const nextCount = Math.min(shakeCountRef.current, 3)
      shakeCountRef.current = nextCount

      if (!skipHaptic) {
        triggerDeviceHaptic(nextCount)
      }

      setIsWobbling(true)
      if (wobbleTimerRef.current !== null) {
        window.clearTimeout(wobbleTimerRef.current)
      }
      // Nhỏ hơn cooldown 450ms để animation CSS luôn khởi động lại mượt ở lần bấm kế tiếp
      wobbleTimerRef.current = window.setTimeout(() => setIsWobbling(false), 420)

      setShakeCount(nextCount)

      if (nextCount >= 3) void revealFortune()
    },
    [isRevealing, revealFortune, todayFortune, triggerDeviceHaptic],
  )

  const enableMotionSensor = useCallback(async () => {
    if (todayFortune || isRevealing || isOpeningRef.current) return
    if (Date.now() - lastShakeTimeRef.current < 450) return

    if (motionEnabled) {
      triggerShakeStep()
      return
    }

    const nextPreviewStep = Math.min(shakeCountRef.current + 1, 3)
    const MotionEvent = window.DeviceMotionEvent as
      | DeviceMotionPermissionConstructor
      | undefined

    if (MotionEvent && typeof MotionEvent.requestPermission === 'function') {
      const permissionPromise = MotionEvent.requestPermission()
      // Gọi rung đồng bộ trong đúng user gesture trước khi await
      triggerDeviceHaptic(nextPreviewStep)
      try {
        const permission = await permissionPromise
        if (permission === 'granted') {
          setMotionEnabled(true)
        } else {
          setStatusMessage('Chưa cấp quyền cảm biến; cậu vẫn có thể chạm trứng 3 lần.')
        }
      } catch (error) {
        console.error('Không thể xin quyền cảm biến chuyển động:', error)
        setStatusMessage('Không bật được cảm biến; cậu vẫn có thể chạm trứng 3 lần.')
      }
      triggerShakeStep(true)
      return
    }

    triggerShakeStep()
  }, [isRevealing, motionEnabled, todayFortune, triggerDeviceHaptic, triggerShakeStep])

  useEffect(() => {
    if (!isOpen || todayFortune || !motionEnabled) return

    let lastX = 0
    let lastY = 0
    let lastZ = 0
    let initialized = false

    function handleMotion(event: DeviceMotionEvent) {
      const acceleration = event.accelerationIncludingGravity
      if (
        !acceleration ||
        acceleration.x === null ||
        acceleration.y === null ||
        acceleration.z === null
      ) {
        return
      }

      if (!initialized) {
        lastX = acceleration.x
        lastY = acceleration.y
        lastZ = acceleration.z
        initialized = true
        return
      }

      const delta =
        Math.abs(acceleration.x - lastX) +
        Math.abs(acceleration.y - lastY) +
        Math.abs(acceleration.z - lastZ)

      lastX = acceleration.x
      lastY = acceleration.y
      lastZ = acceleration.z

      if (delta > 22) triggerShakeStep()
    }

    window.addEventListener('devicemotion', handleMotion)
    return () => window.removeEventListener('devicemotion', handleMotion)
  }, [isOpen, motionEnabled, todayFortune, triggerShakeStep])

  const slotLabel = getEggSlotLabel(slotInfo.slot)

  return (
    <>
      <span className="daily-egg-haptic-proxy" aria-hidden="true">
        <input
          id="daily-egg-haptic-switch"
          type="checkbox"
          tabIndex={-1}
          ref={(el) => {
            if (el) el.setAttribute('switch', '')
          }}
        />
        <label ref={hapticLabelRef} htmlFor="daily-egg-haptic-switch" />
      </span>
      {hasUnopenedToday && (
        <button
          type="button"
          className="daily-egg-launcher is-unopened"
          onClick={() => setIsOpen(true)}
          aria-label={`Lượt lắc trứng ${slotLabel}`}
        >
          <img
            src="/assets/kitty-egg.webp"
            alt=""
            aria-hidden="true"
            className="daily-egg-launcher-image"
          />
          <span className="daily-egg-dot" aria-hidden="true" />
        </button>
      )}

      {isOpen && (
        <div
          className="daily-egg-backdrop"
          role="presentation"
          onClick={() => setIsOpen(false)}
        >
          <section
            className={`daily-egg-modal ${todayFortune ? 'has-fortune' : ''} ${
              isWobbling ? `is-shaking shake-lvl-${shakeCount}` : ''
            }`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="daily-egg-title"
            onClick={(event) => event.stopPropagation()}
          >
            {todayFortune ? (
              <>
                <h2
                  id="daily-egg-title"
                  className="daily-egg-fortune-title"
                >
                  LỜI CHÚC TỐT LÀNH
                </h2>
                <p className="daily-egg-fortune">“{todayFortune.fortune_text}”</p>
                {statusMessage && (
                  <p className="daily-egg-status" role="status">{statusMessage}</p>
                )}
                <button
                  type="button"
                  className="daily-egg-primary"
                  onClick={() => setIsOpen(false)}
                >
                  Cất lời chúc
                </button>
              </>
            ) : (
              <>
                <h2 id="daily-egg-title">
                  Trứng May Mắn
                </h2>
        
                <button
                  type="button"
                  className={`daily-egg-shell ${
                    isWobbling ? `is-wobbling shake-lvl-${shakeCount}` : ''
                  }`}
                  onClick={() => void enableMotionSensor()}
                  aria-label={`Lắc hoặc chạm để làm nứt trứng, tiến độ ${shakeCount} trên 3`}
                >
                  <span className="daily-egg-shell-motion" key={shakeCount}>
                    <img
                      src={eggImage}
                      alt=""
                      aria-hidden="true"
                      className="daily-egg-shell-image"
                    />
                    <svg
                      className="daily-egg-cracks"
                      viewBox="0 0 180 180"
                      aria-hidden="true"
                    >
                      {shakeCount >= 1 && (
                        <g className="daily-egg-crack">
                          <path
                            className="daily-egg-crack-highlight"
                            pathLength={1}
                            d="M101 57 96 64 103 69 94 76 100 82 91 90"
                          />
                          <path
                            className="daily-egg-crack-line"
                            pathLength={1}
                            d="M101 57 96 64 103 69 94 76 100 82 91 90"
                          />
                        </g>
                      )}
                      {shakeCount >= 2 && (
                        <g className="daily-egg-crack">
                          <path
                            className="daily-egg-crack-highlight"
                            pathLength={1}
                            d="M94 76 86 73 82 79"
                          />
                          <path
                            className="daily-egg-crack-line"
                            pathLength={1}
                            d="M94 76 86 73 82 79"
                          />
                          <path
                            className="daily-egg-crack-highlight"
                            pathLength={1}
                            d="M91 90 98 96 90 102 96 109 88 116"
                          />
                          <path
                            className="daily-egg-crack-line"
                            pathLength={1}
                            d="M91 90 98 96 90 102 96 109 88 116"
                          />
                        </g>
                      )}
                      {shakeCount >= 3 && (
                        <g className="daily-egg-crack">
                          <path
                            className="daily-egg-crack-highlight"
                            pathLength={1}
                            d="M98 96 106 92 110 96"
                          />
                          <path
                            className="daily-egg-crack-line"
                            pathLength={1}
                            d="M98 96 106 92 110 96"
                          />
                          <path
                            className="daily-egg-crack-highlight"
                            pathLength={1}
                            d="M90 102 82 98 77 104 83 110 76 116"
                          />
                          <path
                            className="daily-egg-crack-line"
                            pathLength={1}
                            d="M90 102 82 98 77 104 83 110 76 116"
                          />
                          <path
                            className="daily-egg-crack-highlight"
                            pathLength={1}
                            d="M96 109 104 114 108 108"
                          />
                          <path
                            className="daily-egg-crack-line"
                            pathLength={1}
                            d="M96 109 104 114 108 108"
                          />
                        </g>
                      )}
                    </svg>
                  </span>
                </button>
                {shakeCount > 0 && (
                  <p className="daily-egg-count">Nứt {shakeCount}/3</p>
                )}
                <div className="daily-egg-progress" aria-label={`Nứt ${shakeCount}/3`}>
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={shakeCount >= step ? 'is-complete' : ''}
                    />
                  ))}
                </div>
                {statusMessage && (
                  <p className="daily-egg-status" role="status">{statusMessage}</p>
                )}
                <button
                  type="button"
                  className="daily-egg-primary"
                  onClick={() => void enableMotionSensor()}
                  disabled={isRevealing}
                >
                  {isRevealing
                    ? 'Đang mở trứng...'
                    : motionEnabled
                      ? 'Lắc điện thoại hoặc chạm để mở'
                      : 'Bắt đầu lắc trứng'}
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </>
  )
}
