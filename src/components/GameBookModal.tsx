import { Activity, Award, BookOpen, Brain, Film, Layers, X } from 'lucide-react';
import React, { useState } from 'react';
import { HudSnapshot } from '../types/game';

interface GameBookModalProps {
  open: boolean;
  hud: HudSnapshot;
  onClose: () => void;
  onPlayReplay: (clipId: string) => void;
}

type BookTab = 'versions' | 'behaviors' | 'rules' | 'ai_stats' | 'replays';

export const GameBookModal: React.FC<GameBookModalProps> = ({
  open,
  hud,
  onClose,
  onPlayReplay,
}) => {
  const [tab, setTab] = useState<BookTab>('versions');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 sm:items-center sm:p-4">
      <div className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0d1526] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold tracking-wide text-white">
              Sổ Tay Volley3D 2v2
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng sổ tay"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-300 active:scale-95 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="grid grid-cols-5 gap-1 border-b border-slate-800 bg-slate-900/80 p-1.5">
          <button
            type="button"
            onClick={() => setTab('versions')}
            className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold transition-colors sm:flex-row sm:gap-1 sm:text-xs ${
              tab === 'versions' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Tính Năng</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('behaviors')}
            className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold transition-colors sm:flex-row sm:gap-1 sm:text-xs ${
              tab === 'behaviors' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            <span>Hành Vi</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold transition-colors sm:flex-row sm:gap-1 sm:text-xs ${
              tab === 'rules' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            <span>Luật 2v2</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('ai_stats')}
            className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold transition-colors sm:flex-row sm:gap-1 sm:text-xs ${
              tab === 'ai_stats' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>4 AI</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('replays')}
            className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold transition-colors sm:flex-row sm:gap-1 sm:text-xs ${
              tab === 'replays' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>Replay</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="book-scroll flex-1 space-y-4 overflow-y-auto p-4 text-xs leading-relaxed text-slate-300">
          {tab === 'versions' && (
            <div className="space-y-4">
              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="flex items-center justify-between text-white">
                  <span className="font-bold text-amber-300">Phiên bản 3.9 · Chuẩn 3 Chạm, Thủ Sâu &amp; Chủ Công Lực Khủng</span>
                  <span className="font-mono-num text-[11px] text-slate-400">Hiện tại</span>
                </div>
                <p>
                  <strong>Chủ công</strong> (#7, #9) sở hữu lực tay &amp; sức bật khủng ưu tiên hàng trên chắn lưới và nhảy cao đập bóng; <strong>Hậu vệ · Chuyền 2</strong> (#12, #3) sở hữu thủ &amp; tốc độ cao chuyên giữ sân dưới, tuyệt đối không bỏ vị trí lao lên khi bóng chưa qua lưới, chỉ chạy lên khi cần đỡ/hất bóng chạm 2 cho chủ công đập rồi quay ngay về vị trí thủ sâu. Giữ chuẩn 3 chạm (chỉ 2 chạm khi bóng bật cao &ge; 2.88m sát lưới) với chỉ số cân bằng giữa 2 đội.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 3.8 · Chính Xác, Thể Lực Trâu 2x &amp; Logic Thực Tế</div>
                <p>
                  Bổ sung chỉ số thứ 6 <strong>Chính xác (Chuẩn)</strong> cho cả 4 AI (trung bình tối đa 80, rất hiếm bứt phá lên tới 95) và phân phối độ hiếm cho toàn bộ 6 chỉ số. Sửa triệt để lỗi spam góc chết 100% và lỗi AI tự lùi ra sau bỏ bóng phía trước. Căn chuẩn lại cụm thanh thể lực theo đúng đội (LAM trái / ĐỎ phải) ngay dưới thanh tỉ số; tăng độ trâu thể lực gấp đôi (giảm nửa mức hao mọi động tác), hồi phục liên tục theo thời gian trong trận và <strong>hồi nhanh +30% thể lực cho cả 4 AI sau mỗi trái điểm</strong>.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 3.7 · AI Chia Sẻ Chiến Thuật, Nhảy Kép &amp; Bắt Lỗi Ánh Mắt</div>
                <p>
                  Thay thế toàn bộ luật ép cứng bằng trí tuệ dùng chung cho cả 4 AI ở mọi vị trí (hàng trước lẫn hàng sau 3m đều có thể lao lên đập và tận dụng cơ hội). Triệt tiêu lỗi cả hai AI cùng dâng hàng trên bằng đội hình so le Trước–Sau linh hoạt (`getDynamicSlot`); bóng rất gần chỉ cần búng nhẹ đỡ tốn thể lực, chỉ trượt cứu bóng khi thật sự quá tầm chạy. Bổ sung quan sát hướng mắt &amp; tư thế đối thủ (nhìn lộ điểm mù, phát hiện 2 người dâng cao để lốp sâu sau lưng) cùng vật lý cân nặng trên không, chống nhảy văng khỏi sân và tách riêng 2 animation Nhảy Tại Chỗ (`jump_windup`) với Nhảy Chạy Đà (`jump_approach`).
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 3.6 · Đột Phá Phòng Thủ, Trượt Xa &amp; Đập Sắc Bén</div>
                <p>
                  Nâng cấp lực trượt cứu bóng xa 1.8m–4.3m theo gia tốc thực tế kèm vùng vươn tay dài suốt thân, cải thiện phản xạ đọc hướng của hậu vệ, bọc lót sau tay đập và chắn hãm lực tạo các pha giằng co kịch tính. Chủ công chấm điểm 9+ vùng tấn công tránh bóng chắn, đánh xé góc/kẽ hở và bỏ nhỏ thông minh; kết quả thắng thua quyết định hoàn toàn bởi phong độ &amp; trình độ AI trong trận.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 3.5 · Dự Đoán Đập Chuẩn Vật Lý &amp; Hitbox Chủ Công</div>
                <p>
                  Tích hợp bộ giải quỹ đạo mô phỏng trực tiếp lực cản gió và xoáy Magnus (`solveExactBallisticShot`) giúp chủ công căn lực đập uy lực rơi chính xác trong sân, đồng thời giữ tỷ lệ &ldquo;lỡ tay&rdquo; dư lực ra ngoài tự nhiên khi mệt hoặc bóng xấu. Đồng bộ độ cao bật nhảy theo đỉnh đường chuyền 2 và mở rộng vùng quét cánh tay đập giúp không còn hụt hitbox.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 3.4 · Chạm 2 Linh Hoạt, Gầm 3 Cấp &amp; Poly Đa Khớp</div>
                <p>
                  Khắc phục triệt để lỗi chạm bóng lần 2: chuyền hai tự động thích ứng theo độ cao bóng (bắt cẳng tay khi bóng thấp, búng trên đầu khi bóng cao) và xoay người đón bóng tự nhiên. Bổ sung 3 cấp độ âm thanh gầm sàn (Nhỏ, Trung Bình, To) tùy lực đập và nâng cấp mô hình 3D nhiều poly cùng hệ xương đầy đủ (cột sống thắt lưng, xương đòn, cổ tay, cổ chân) giúp tay vào bóng êm mượt.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 3.2 · Khán Giả 3D, Thể Lực &amp; Chuyên Gia AI</div>
                <p>
                  Bổ sung khán đài 3D với hơn 120 khán giả cổ vũ trực tiếp theo từng đội cùng thanh thể lực trực tiếp 4 AI trên HUD, trạng thái kiệt sức nằm sân hồi lực, biến thể giao bóng (nhảy đập, nổi, ném bổng) và vật lý tưng banh khi lực đập áp đảo chỉ số thủ.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-200">Phiên bản 3.0 · Tối Ưu Honor X50</div>
                <p>
                  Giao diện Spectator tối giản cho màn hình dọc/ngang Honor X50, góc nhìn tự động điều chỉnh FOV, đồng hồ tốc độ bóng km/h gọn nhẹ và phím chạm chuẩn 44px.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-sky-300">Phiên bản 2.4 · Replay & Hiệu Ứng Đập Mạnh</div>
                <p>
                  Bộ đệm Replay 60Hz lưu 6 pha ghi điểm ấn tượng gần nhất, phát lại Slow-Motion cận cảnh. Tích hợp vệt bóng theo tốc độ, vòng sóng xung kích khi đập bóng uy lực và hạt bụi trượt sân.
                </p>
              </div>

              <div className="space-y-1.5 border-b border-slate-800 pb-3">
                <div className="font-bold text-emerald-300">Phiên bản 2.0 · Cây Hành Vi AI & Thể Lực</div>
                <p>
                  4 AI vận hành bằng Behavior Tree: Giao bóng nổi/nhảy, Đỡ bước 1, Chuyền 2, Chạy đà bật nhảy đập bóng, Bỏ nhỏ, Bám chắn lưới và Trượt cứu bóng. Thể lực giảm dần theo pha bóng khiến AI có thể mắc lỗi — không bất tử.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-slate-200">Phiên bản 1.0 · Vật Lý 120Hz & Âm Thanh Thực</div>
                <p>
                  Mô phỏng trọng lực, lực cản khí động học, xoáy Magnus chúi bóng khi đập, rung lưới đàn hồi khi chạm mép băng, nhân vật Poly 14 khớp xương và âm thanh tổng hợp Web Audio sống động.
                </p>
              </div>
            </div>
          )}

          {tab === 'behaviors' && (
            <div className="space-y-3">
              {/* Live Current AI Behaviors */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold text-amber-300">Trạng Thái Hành Vi Hiện Tại (Live)</span>
                  <span className="text-[10px] text-slate-400">Cập nhật theo trận</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {hud.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-sm ${
                            p.team === 'A' ? 'bg-sky-400' : 'bg-rose-500'
                          }`}
                        />
                        <span className="font-semibold text-white">
                          #{p.number} {p.shortName}
                        </span>
                      </div>
                      <span
                        className={`max-w-[155px] truncate text-right text-[11px] font-medium ${
                          p.isExhausted ? 'text-rose-400' : 'text-sky-300'
                        }`}
                      >
                        {p.isExhausted ? 'Kiệt sức · Nằm hồi lực' : p.lastBehavior}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Role Anchors & Anti-Abandonment */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                <div className="font-bold text-white">1. Vai Trò &amp; Vị Trí Neo 2 Tuyến (4 AI)</div>
                <div className="space-y-1.5">
                  <p>
                    <strong className="text-sky-300">Chủ công (#7 M. Khôi, #9 T. Kiệt)</strong> — <em>Lực 86 · Nhảy 84 · Tốc 76 · Thủ 69 · Chuẩn 76</em>:
                    Neo hàng trên tại <code className="text-amber-300">2.15m</code>. Khi đối thủ chuyền bóng tiến lên <code className="text-amber-300">1.05m</code> trực chắn lưới; khi đội nhà vừa đỡ bước 1 lùi nhẹ về <code className="text-amber-300">2.55m</code> lấy đà chờ bóng hất cao để nhảy đập. Nếu Hậu vệ bất ngờ lên đập bóng cao trước mặt (&lt; 3.35m) thì Chủ công lùi <code className="text-amber-300">4.85m</code> bọc lót.
                  </p>
                  <p>
                    <strong className="text-emerald-300">Hậu vệ · Chuyền 2 (#12 H. Đăng, #3 G. Bảo)</strong> — <em>Thủ 86 · Tốc 82 · Bền 82 · Lực 70 · Chuẩn 78</em>:
                    Neo sân dưới tại <code className="text-amber-300">5.05m</code> (lùi sâu tới <code className="text-amber-300">5.35–5.75m</code> khi đối thủ bật nhảy đập). Cấm chạy lên lưới khi đối thủ đang chuyền 1–2 bên sân họ; chỉ chạy lên khi cần đỡ bước 1 hoặc hất chạm 2, và sau khi bóng chạm 2 lập tức lùi ngay về <code className="text-amber-300">5.05m</code> thủ sâu.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    * Chống chồng người: Nếu 2 AI đồng đội tiến lại gần nhau &lt; 1.15m sẽ tự tách ngang sang 2 cánh.
                  </p>
                </div>
              </div>

              {/* Priority Order */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                <div className="font-bold text-white">2. Thứ Tự Ưu Tiên Cây Hành Vi (Từ Cao Xuống Thấp)</div>
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>
                    <strong className="text-rose-300">Nằm hồi kiệt sức:</strong> Khi thể lực &le; 1.5% → gục nằm sân hồi <code className="text-amber-300">19–25.5%/s</code> tới khi đạt &ge; 88% mới đứng dậy.
                  </li>
                  <li>
                    <strong className="text-white">Giao bóng (cuối sân 8.38m):</strong> 52% <em>Nhảy phát uy lực</em> (nếu Lực &ge; 80 &amp; Thể lực &gt; 52%), 18% hoặc khi đối thủ kiệt sức chọn <em>Ném bổng sâu</em>, còn lại <em>Phát nổi</em>. Nhắm vào đối thủ yếu thể lực hoặc khoảng trống, sai số theo chỉ số <em>Chuẩn</em>.
                  </li>
                  <li>
                    <strong className="text-amber-300">Trượt cứu bóng nguy cấp:</strong> Chỉ kích hoạt khi bóng thấp &lt; 2.45m, cách người <code className="text-amber-300">1.98–3.55m</code> và <strong>chạy thường không kịp</strong> (thời gian rơi 0.10–0.72s, thể lực &gt; 14%). Hao mạnh <strong>8.5 thể lực</strong>; bóng gần trong tầm chạy thì tuyệt đối không trượt mà bước tới búng nhẹ.
                  </li>
                  <li>
                    <strong className="text-sky-300">Chắn lưới (Chỉ Chủ công):</strong> Đứng tại <code className="text-amber-300">0.58m</code> khi đối thủ đã chạm &ge; 2 bên sân họ (&lt; 4.4m). Bật <em>Nhảy tại chỗ</em> với tỷ lệ đọc nhịp <code className="text-amber-300">54–88%</code> theo Thủ: có thể <em>Chắn ghi điểm (Stuff)</em> hoặc <em>Chắn chạm hãm lực (Soft)</em> tính là chạm 1.
                  </li>
                  <li>
                    <strong className="text-amber-300">Đập bóng (Chạm 3 hoặc Chạm 2 siêu cao):</strong> Bắt buộc đánh 3 chạm; chỉ cho phép đập ngay chạm 2 nếu chạm 1 bật cực cao &ge; 2.88m sát lưới (&lt; 1.25m) và AI đứng gần &lt; 1.15m. Tự phân biệt <em>Nhảy tại chỗ</em> với <em>Nhảy chạy đà</em> kèm trọng lượng cơ thể chống văng khỏi sân. Nếu bóng chạm 3 quá thấp (&lt; 1.72m khi đứng đất) sẽ đánh cứu an toàn qua lưới.
                  </li>
                  <li>
                    <strong className="text-emerald-300">Đỡ Bước 1 &amp; Hất Chuyền 2:</strong> Tự đổi <em>Đệm cẳng tay</em> (bóng &lt; 1.48m) hoặc <em>Búng trên đầu</em> (&ge; 1.48m), tự nhảy tại chỗ nếu bóng bổng 2.32–3.6m.
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-300">
                      <li><strong>Chạm 1:</strong> Đỡ thấp nhẹ (~1.48–1.56m) về khu giữa sân (2.55–2.68m). Nếu bị đập &ge; 84 km/h vượt chỉ số Thủ ở xa người có xác suất <em>tưng banh văng</em> (tối đa 46%).</li>
                      <li><strong>Chạm 2:</strong> Hất banh cao vòng cung (~3.8–4.4m vượt lưới 2.43m, đích đến 3.08–3.24m tại 1.32m) cho Chủ công chạy đà đập trên cao.</li>
                    </ul>
                  </li>
                  <li>
                    <strong className="text-slate-200">Phân công &amp; Giữ đội hình:</strong> Chạm 1 bóng sâu (&ge; 2.45m) ưu tiên Hậu vệ, bóng ngắn (&lt; 2.15m) ưu tiên Chủ công; phạt 0.24s nếu đồng đội đang nhảy chắn để người kia bọc lót. Không bóng bên sân → giữ chặt 1 Trên – 1 Dưới.
                  </li>
                </ol>
              </div>

              {/* Spike Target & Defense Logic */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-1.5">
                <div className="font-bold text-white">3. Trí Tuệ Tấn Công, Đọc Hướng &amp; Thể Lực</div>
                <p>
                  • <strong>Chọn điểm đập (7–11 vùng):</strong> Chấm điểm theo khoảng trống xa 2 đối thủ, đối thủ đang trượt/kiệt sức, <strong>góc khuất sau hướng mắt nhìn (facingYaw)</strong> và phạt nặng nếu đối thủ cùng bỏ sân sau (&lt; 4.35m → đánh sâu 6.95m). Tự phạt để <strong>tránh spam lặp 1 góc chết</strong> và tăng độ lệch hình chuông (có thể chệch biên/dư lực ra ngoài) theo chỉ số <em>Chuẩn</em> + độ mệt.
                </p>
                <p>
                  • <strong>Bỏ nhỏ &amp; Lực đập trên cao:</strong> Tỷ lệ 34% bỏ nhỏ qua đầu tay chắn nếu hậu vệ đối thủ đứng lùi (&gt; 4.2m). Tiếp xúc càng cao trên 2.62m lực đập càng nhanh và xoáy topspin cắm dốc mạnh hơn.
                </p>
                <p>
                  • <strong>Phản xạ &amp; Thể lực:</strong> AI đọc bóng đối thủ có độ trễ <code className="text-amber-300">55–210ms</code> + sai số nhẹ khi bóng nhanh hoặc giao nổi. Thể lực hồi liên tục trong trận (<code className="text-amber-300">2.6–13.5%/s</code>) và <strong>hồi nhanh +30% cho cả 4 AI sau mỗi điểm</strong>.
                </p>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="mb-1 font-bold text-white">Thể thức 2 Hiệp · Chạm 8 Điểm</div>
                <p>
                  Mỗi hiệp đấu chạm <strong>8 điểm</strong> (cách biệt tối thiểu 2 điểm, tối đa 12 điểm). Thắng 2 hiệp chính giành chiến thắng; nếu hòa 1–1 sẽ đấu thêm Hiệp 3 quyết thắng.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="mb-1 font-bold text-white">Giới Hạn 3 Chạm Chuẩn 2v2 Quốc Tế</div>
                <p>
                  Mỗi đội tối đa <strong>3 lần chạm bóng</strong>. Theo luật FIVB 2v2, pha chắn lưới (Block) được tính là lần chạm thứ 1 và người chắn vẫn được chạm bóng lần kế tiếp.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="mb-1 font-bold text-white">Kích Thước Sân & Lưới Tiêu Chuẩn</div>
                <p>
                  Sân dài <strong>16m × 8m</strong>, lưới cao <strong>2.43m</strong>, hai ăng-ten giới hạn tại biên <strong>±4.0m</strong>. Bóng chạm vạch biên được tính TRONG sân; chạm ăng-ten, cột lưới, chui dưới lưới hoặc ra ngoài đều tính lỗi mất điểm.
                </p>
              </div>
            </div>
          )}

          {tab === 'ai_stats' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Chỉ số dao động cân bằng mỗi trận</span>
                <span className="font-mono-num">Max Speed: {hud.peakSpeedKmh} km/h</span>
              </div>
              {hud.players.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/75 p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-sm ${
                          p.team === 'A' ? 'bg-sky-400' : 'bg-rose-500'
                        }`}
                      />
                      <span className="font-bold text-white">
                        #{p.number} {p.shortName}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {p.number === 7 || p.number === 9 ? 'Chủ công' : 'Hậu vệ · Chuyền 2'}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        p.isExhausted ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      {p.isExhausted ? 'Kiệt sức · Đang hồi phục' : p.lastBehavior}
                    </span>
                  </div>

                  {/* Dynamic Energy Bar */}
                  <div className="mb-2 flex items-center gap-2">
                    <span className="w-14 text-[11px] text-slate-400">Thể lực</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          p.energy > 60
                            ? 'bg-emerald-400'
                            : p.energy > 35
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${p.energy}%` }}
                      />
                    </div>
                    <span className="font-mono-num w-9 text-right text-[11px] text-white">
                      {p.energy}%
                    </span>
                  </div>

                  {/* Core Attributes */}
                  <div className="grid grid-cols-3 gap-1.5 pt-1 text-center sm:grid-cols-6">
                    <div className="rounded bg-slate-800/80 py-1">
                      <div className="text-[10px] text-slate-400">Lực</div>
                      <div className="font-mono-num font-bold text-white">{p.stats.power}</div>
                    </div>
                    <div className="rounded bg-slate-800/80 py-1">
                      <div className="text-[10px] text-slate-400">Nhảy</div>
                      <div className="font-mono-num font-bold text-white">{p.stats.jump}</div>
                    </div>
                    <div className="rounded bg-slate-800/80 py-1">
                      <div className="text-[10px] text-slate-400">Tốc</div>
                      <div className="font-mono-num font-bold text-white">{p.stats.speed}</div>
                    </div>
                    <div className="rounded bg-slate-800/80 py-1">
                      <div className="text-[10px] text-slate-400">Bền</div>
                      <div className="font-mono-num font-bold text-white">{p.stats.stamina}</div>
                    </div>
                    <div className="rounded bg-slate-800/80 py-1">
                      <div className="text-[10px] text-slate-400">Thủ</div>
                      <div className="font-mono-num font-bold text-white">{p.stats.defense}</div>
                    </div>
                    <div className="rounded bg-slate-800/80 py-1">
                      <div className="text-[10px] text-amber-300">Chuẩn</div>
                      <div className="font-mono-num font-bold text-amber-300">{p.stats.accuracy}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'replays' && (
            <div className="space-y-2.5">
              {hud.replayClips.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-slate-400">
                  Chưa có pha ghi điểm nào được lưu. Khi AI ghi điểm, hệ thống tự động lưu clip tại đây!
                </div>
              ) : (
                hud.replayClips.map((clip) => (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onPlayReplay(clip.id);
                    }}
                    className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-left transition-colors active:scale-[0.99] hover:border-amber-500/50 hover:bg-slate-800"
                  >
                    <div>
                      <div className="font-semibold text-white">{clip.label}</div>
                      <div className="text-[11px] text-slate-400">
                        {clip.scorerTeam === 'A' ? 'Điểm Đội Lam Hải' : 'Điểm Đội Hoàng Hôn'} · Tỉ số {clip.scoreLabel}
                      </div>
                    </div>
                    <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                      Xem
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
