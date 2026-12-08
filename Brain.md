# Brain.md — Volley3D AI Arena (2v2 Autonomous Behavior Tree Volleyball)

> **Mục đích file**: Bộ nhớ ngữ cảnh kỹ thuật trung tâm cho dự án game bóng chuyền 3D 2v2. Mọi thay đổi kiến trúc, luật chơi, chỉ số AI, tọa độ 3D và tối ưu thiết bị đều được ghi chép tại đây để duy trì tính nhất quán khi phát triển lâu dài.

---

## 1. Tổng Quan & Mục Tiêu Thiết Kế
- **Thể loại**: 3D 2v2 Volleyball Spectator & Simulation (4 AI tự thi đấu qua Behavior Tree).
- **Thiết bị mục tiêu**: Android Honor X50 (màn hình AMOLED tỷ lệ dọc/ngang, cảm ứng chạm 44px+, GPU Adreno/tối ưu WebGL).
- **UI/HUD Philosophy**: Tối giản tuyệt đối — không chữ rác, không thẻ thừa che sân. Bảng điểm thu gọn động theo tên/màu đội, chỉ số tốc độ `km/h` chiếu 3D gắn trực tiếp theo trái banh (60fps), thanh Replay thu gọn sát mép dưới không che giữa sân, nút camera, replay, âm thanh, **Cúp Giải Đấu 10 Đội** và **icon Quyển Sách** chứa toàn bộ tính năng/luật/chỉ số theo phiên bản.

---

## 2. Hệ Tọa Độ & Kích Thước Sân Chuẩn Quốc Tế (Three.js Right-Handed)
- **Đơn vị**: 1 unit = 1 mét (`m`).
- **Mặt sân**: `Y = 0`.
- **Trục X (Chiều dài sân)**: `-8.0m` đến `+8.0m` (Tổng chiều dài `16.0m`).
  - **Team A (Xanh Lam - Cyan/Blue)**: Sân bên trái (`X < 0`, từ `-8.0` đến `0`).
  - **Team B (Cam Đỏ - Amber/Red)**: Sân bên phải (`X > 0`, từ `0` đến `+8.0`).
- **Trục Z (Chiều rộng sân)**: `-4.0m` đến `+4.0m` (Tổng chiều rộng `8.0m`).
- **Lưới (Net)**:
  - Nằm tại `X = 0`.
  - Chiều cao mép trên lưới: `2.43m` (chuẩn nam quốc tế).
  - Chiều cao mép dưới lưới: `1.43m` (lưới rộng `1.0m`).
  - Cột lưới: `Z = ±4.55m`.
  - Ăng-ten (Antennas): `Z = ±4.0m`, cao từ `1.43m` lên `3.23m` (`+0.8m` trên mép lưới).
- **Bóng (Volleyball)**:
  - Bán kính chuẩn: `R = 0.105m` (đường kính `21cm`, chu vi `~66cm`).
  - Khối lượng chuẩn: `0.27 kg`.

---

## 3. Luật Bóng Chuyền 2v2 Quốc Tế Đang Áp Dụng
1. **Thể thức trận đấu**:
   - **Đấu Nhanh (`QUICK_MATCH_RULES`)**: Đấu **2 hiệp chính** (chạm **8 điểm**, cách biệt tối thiểu **2 điểm**, tối đa **12 điểm**); hòa 1–1 đấu Set 3 Tie-break chạm 8 điểm.
   - **Giải Đấu Vô Địch 10 Đội (`TOURNAMENT_MATCH_RULES`)**: Chọn 1 trong 4 hạng đặc điểm (`Tân binh`, `Có kinh nghiệm`, `Chuyên nghiệp`, `Thiên tài` — 10 đội đồng hạng đấu với nhau). Mỗi hiệp chạm **15 điểm** (cách biệt 2 điểm, kéo dài tối đa **21 điểm**, thắng 2/3 hiệp). Nhánh đấu loại trực tiếp 4 giai đoạn: Vòng 1 (10 đội · 5 trận) → Tứ Kết (5 đội · 2 trận + 1 đội dư đặc cách vào Bán Kết) → Bán Kết (3 đội · 1 trận + 1 đội dư đặc cách vào Chung Kết) → Chung Kết tranh Cúp. Đội thắng nghỉ ngơi trong khi chuyển cặp đấu khác; hỗ trợ tự động chuyển trận hoặc xem nhanh `1x / 1.5x / 2x`.
2. **Tính điểm Rally Point**: Mọi pha bóng kết thúc đều có điểm cho đội thắng pha và quyền giao bóng.
3. **Giới hạn 3 lần chạm & Luật Chống Chạm Kép (Double Contact)**:
   - Mỗi đội được tối đa **3 lần chạm** trước khi đưa bóng qua lưới.
   - **Chạm chắn (Block) ĐƯỢC TÍNH là lần chạm thứ 1** trong luật 2v2 quốc tế; người chắn vẫn được phép chạm bóng lần 2 ngay sau pha chắn.
   - Ngoài trường hợp chắn bóng, **1 cầu thủ tuyệt đối không được chạm bóng 2 lần liên tiếp (Double Contact Fault)**. Hệ thống trọng tài AI tự động phát hiện và phạt điểm ngay lập tức.
4. **Lỗi vi phạm & Swept-Check Toàn Diện (60Hz)**:
   - Bóng chạm đất trong sân (tính cả vạch biên nếu tâm bóng chiếu xuống cách hình chữ nhật sân thỏa mãn khoảng cách hình học tròn `dx² + dz² ≤ R²` tại 4 góc hoặc chạm vạch biên).
   - Bóng ra ngoài sân (`|X| > 8 + R` hoặc `|Z| > 4 + R`).
   - Bóng cắt mặt phẳng lưới `X = 0`:
     + **Ngoài khoảng ăng-ten ở MỌI chiều cao**: `|Z| >= 4.0 - R` (kể cả bóng bay vút qua đỉnh ăng-ten > 3.23m) đều tính lỗi chạm/ngoài ăng-ten mất điểm.
     + **Chui dưới lưới**: `Y + R < 1.43m` khi qua `X = 0` tính lỗi chui lưới mất điểm.
     + **Va chạm thân lưới & mép băng**: Xét khoảng cách từ tâm bóng đến dải lưới theo bán kính bóng `R = 0.105m`.
   - Quá 3 chạm (`touches > 3`).
   - Lỗi qua sân / chạm lưới (Net Fault) khi AI vượt qua vạch giữa sân quá sâu hoặc va vào thân lưới.

---

## 4. Kiến Trúc Vật Lý Bóng (60Hz Fixed Timestep)
- **Trọng lực**: `g = -9.81 m/s²`.
- **Lực cản không khí (Air Drag)**: Tỷ lệ bình phương vận tốc `F_drag = -k_d * |v| * v`.
- **Hiệu ứng Magnus (Xoáy bóng) Chuẩn Hóa 2 Sân**:
   - Khi đập bóng tạo `topspin` (xoáy tới quanh trục Z), chuẩn hóa dấu xoáy theo hướng di chuyển của bóng: `sign(omega_z) = -sign(v_x)`. Nhờ đó, cả Đội A (đập bóng sang phải `v_x > 0`, xoáy âm `omega_z < 0`) lẫn Đội B (đập bóng sang trái `v_x < 0`, xoáy dương `omega_z > 0`) đều nhận được gia tốc kéo bóng chúi mạnh xuống sân đối phương: `a_magnus = k_m * (omega × v)`.
   - Giao bóng nổi (`float serve`) có nhiễu khí động học nhẹ theo hàm sin tần số thấp khiến bóng lắc khó đoán.
- **Va chạm lưới đàn hồi & Lỗi chạm lưới (Swept Check X = 0)**:
   - Nội suy chính xác thời điểm bóng cắt lưới qua `t = -prevPos.x / (currPos.x - prevPos.x)` để tính `(yCross, zCross)`.
   - Phân biệt rõ `net_tape_cross` (sượt mép băng trên `[2.37m, 2.43m]` rồi rơi sang sân đối phương — hợp lệ), `net_tape_rebound` (bật ngược về sân mình) và `net_mesh` (chạm thân lưới `1.43m–2.37m`).
   - Khi giao bóng hoặc đã chạm hết 3 lần (`activeTouches >= 3`) mà bóng chạm thân lưới (`net_mesh`) hay bật ngược (`net_tape_rebound`) -> **xử thua điểm ngay lập tức (`awardPoint`)**; nếu đội vẫn còn lượt chạm (`< 3`) trong pha bóng sống thì đồng đội được phép cứu bóng bật ngược từ lưới.
- **Vật lý nảy sàn thực tế theo vận tốc chạm (Swept Check Y = R)**:
   - Kiểm tra nội suy tiếp đất sàn khi `prevPos.y > R` và `currPos.y <= R`.
   - Giữ `ball.inPlay = true` sau khi `floor_hit` kết thúc pha bóng để bóng tiếp tục nảy và lăn tự nhiên trong giai đoạn `point_end`.
   - Hệ số nảy (`restitution`) làm mượt liên tục theo vận tốc chạm dọc: `restitution = 0.52 + 0.26 * clamp((|v_y| - 2.0) / 10.0, 0, 1)` (từ `0.52` đến `0.78`) không bị nhảy nấc gián đoạn.
   - Khử rung nảy vi mô khi bóng dừng: Khi ở trạng thái `point_end` và vận tốc nảy `|v_y| < 0.35 m/s`, đặt ngay `v_y = 0` và khóa `pos.y = R` để bóng lăn nhẹ mượt mà rồi đứng yên.

---

## 5. Hệ Thống AI Cây Hành Vi (Behavior Tree) & Hệ Thống 4 Cấp Bậc (v4.0)
Xóa bỏ lối chỉ số tĩnh; cả 4 AI giờ có **hệ thống 4 cấp bậc đặc điểm độc lập ngẫu nhiên** mỗi trận, kèm vai trò và vị trí neo 2 tuyến (`getRoleHomePosition`):
- **4 Cấp Bậc AI Độc Lập (`AiTier`) Thang Điểm 1–90**:
  1. **Tân binh (`rookie`)**: Chỉ số dao động từ `1–30` (Tỷ lệ xuất hiện `25%`).
  2. **Có kinh nghiệm (`experienced`)**: Chỉ số dao động từ `31–50` (Tỷ lệ xuất hiện `40%`).
  3. **Chuyên nghiệp (`pro`)**: Chỉ số dao động từ `51–70` (Tỷ lệ xuất hiện `25%`).
  4. **Thiên tài (`genius`)**: Chỉ số dao động từ `71–90` (Tỷ lệ xuất hiện `10%`).
  - **Phân phối chỉ số & Cân bằng 2 đội**: Dùng phân phối `Math.pow(u, 1.1)` tránh nén đáy tier, kết hợp cân bằng gacha đầu trận sao cho **chênh lệch trung bình cấp bậc giữa Team A và Team B không vượt quá 1 bậc**.
  - **Ngưỡng kích hoạt theo thang `1–90`**: Nhảy phát bóng mở khóa khi `statNorm(power) >= 0.60` (tương đương `power >= 55`, nhóm Chuyên nghiệp & Thiên tài); đập bóng sấm sét (`isMonsterPowerSlam`) kích hoạt khi `isSpikeActive`, `lastStrikePowerStat >= 62` và tốc độ chạm sàn thực tế `≥ 22.8 m/s` (`82 km/h`).
  - **Phân vai thiên hướng (Role Bias rõ rệt)**:
    + **Chủ công (`attacker` — #7 M. Khôi, #9 T. Kiệt)**: `power/jump +6`, `defense/stamina -4` (clamp `[1, 90]`). Giữ hàng trên (`|X| ~ 2.15m`), chắn lưới chính khi đối thủ tấn công (`|X| ~ 1.05m`); khi đồng đội hất bóng cao thì chạy đà nhảy đập uy lực trên cao (`2.95m–3.55m`).
    + **Hậu vệ · Chuyền 2 (`defender` — #12 H. Đăng, #3 G. Bảo)**: `defense/stamina +6`, `speed/accuracy +3`, `power/jump -4` (clamp `[1, 90]`). Giữ sân sau (`|X| ~ 5.05m`), đỡ bước 1 thấp gọn (`~1.48–1.56m`), lao lên hất banh cao chạm 2 (`~3.8–4.4m`), rồi lùi ngay về sân sau bọc lót.
- **Công Thức Chuẩn Hóa Chỉ Số Toàn Hệ Thống**:
  `statNorm = (val - 1) / 89` (ánh xạ chuẩn xác thang `1–90` về khoảng `[0, 1]`).
- **Cân Bằng Thể Lực & Trạng Thái Kiệt Sức**:
  - **Hồi phục theo Stamina tại `awardPoint`**: Không còn cộng cứng 30%, lượng hồi sau mỗi điểm tỉ lệ thuận theo chỉ số sức bền của từng AI: `recovery = 10% + 8% * statNorm(stamina)` (dao động trong vùng `10%–18%`).
  - **Hồi phục nghỉ giữa Set & Luân phiên giao bóng**: Khi chuyển sang Set mới (Set 2 / Set 3), cả 4 AI hồi mạnh `+40%` thể lực (tối thiểu đạt `85%`) và xóa trạng thái kiệt sức; quyền giao bóng mở màn luân phiên (Set 2 đổi đội so với Set 1, Set 3 tung đồng xu ngẫu nhiên).
  - **Thoát kiệt sức nhanh (28%)**: Khi cạn thể lực (0%), AI chỉ gục nằm sân ngắn cho tới khi hồi đạt ngưỡng `28%` (thay vì bắt nằm tới `88%`), giúp tránh tình trạng chấp người kéo dài suốt nhiều pha liên tiếp.
  - **Mệt mỏi thực tế không bất tử**: Khi thể lực giảm dần, tốc độ di chuyển và độ cao bật nhảy giảm mượt tương ứng, tỷ lệ tưng banh khi thủ cú đập mạnh tăng lên theo mức mệt.
- **Dự Đoán Quỹ Đạo AI Đồng Bộ Vật Lý Thật (Step Simulation)**:
  - Thay vì công thức parabol thuần (chỉ có `g`), AI sử dụng vòng lặp mô phỏng bước tiến (`dt = 1/30s`) tích hợp đầy đủ trọng lực `g`, lực cản không khí `Air Drag` và xoáy `Magnus`.
  - Nhờ đó, AI dự đoán chính xác điểm rơi và thời điểm chạm bóng của cả các cú đập topspin uy lực `95–128 km/h` mà không bị sai số hệ thống.

- **Cây hành vi (`Selector -> Sequence`)**:
  1. `ServeSequence`: Chạy ra sau vạch cuối sân (`|X| = 8.38m`) -> tung bóng -> nhảy giao / giao nổi / ném bổng chiến thuật theo thể lực và chỉ số.
  2. `EmergencyDiveSequence`: Chỉ kích hoạt khi bóng **thật sự vượt ngoài tầm chạy thường** (`dist > runnableReach + 0.16m`), đốt mạnh thể lực trượt cứu bóng. Bóng trong tầm chân thì bước tới búng nhẹ đỡ tốn sức.
  3. `BlockSequence`: Chủ công bám sát tay đập đối phương (cả pha chạm 2 nhảy sát lưới), roll xác suất `readChance` đúng **1 lần/pha công kích** qua `lastBlockSig` và chỉ bật nhảy khi vào đúng cửa sổ công kích; khi đang chắn trên không (`!isGrounded && pose === 'block'`) không bị `receiveOrSetSequence` cướp chạm (Stuff Block hoặc Soft Block tính là chạm 1).
  4. `SpikeAttackSequence`: Bật nhảy đập bóng từ quả hất banh cao chạm 2 (chặn `matchedContactY <= peakProbe.peakY - 0.08`, bóng thấp dưới mép lưới khi đứng đất bắt buộc đẩy/chuyền bổng an toàn qua lưới). Quan sát hướng mắt `facingYaw` của đối thủ, khai thác điểm mù và tránh spam 1 góc liên tục.

---

## 6. Hệ Thống Replay, Khán Giả 3D, Âm Thanh Thực Tế & Mô Hình
- **Replay Ring Buffer 260 Frames & Tốc Độ Chuẩn Xác (v4.2)**:
  - Lưu 260 frames (~4.3 giây ở 60Hz), đồng thời ghi trọn **frame chạm cuối cùng** ngay trước `captureHighlight` trong `awardPoint` để không bị cắt mất khoảnh khắc bóng chạm sàn/lưới.
  - Đồng bộ `bb.ball.speedKmh = sp` ngay tại thời điểm vung tay ở mọi cú đánh (`serve`, `set`, `spike`, `bump`, `block`) và tách `lastHeroStrikeKmh` / `lastShotSpeedByTeam` khỏi `peakSpeedThisRally` để nhãn tốc độ `Replay` phản ánh **đúng pha bóng ghi điểm cuối cùng** (tránh lỗi đập `94 km/h` nhưng replay lấy nhầm cú đánh `114 km/h` từ đầu rally).
  - Giao diện `REPLAY` thu gọn thành 1 dải mảnh đặt sát trên thanh điều khiển dưới cùng (kèm thanh tiến trình 2px), giữ 100% tầm nhìn giữa sân.
  - **Chỉ số `km/h` gắn liền với trái banh**: Chiếu tọa độ 3D `(ball.pos.x, ball.pos.y + 0.34, ball.pos.z)` qua `camera.project` mỗi khung hình để cập nhật trực tiếp DOM overlay theo bóng ở 60fps.
- **Nhân vật 3D Đa Khớp Poly Cao, Vật Lý Cân Nặng & Nhảy Kép**: Nâng cấp lên hệ xương đầy đủ (`pelvis -> waist -> torso -> neck -> headGroup`, 4 khớp tay `clavicle -> arm -> forearm -> hand`, 3 khớp chân `thigh -> shin -> foot`) với hình khối poly mịn. Tách riêng 2 animation **Nhảy Tại Chỗ (`jump_windup`)** và **Nhảy Chạy Đà (`jump_approach`)**, cân bằng quán tính ngang trên không theo hệ số cân nặng (`getBodyWeightFactor`), lực cản khí động (`exp(-1.65*dt)`), và khóa biên giới hạn sân ngăn AI nhảy văng khỏi sân.
- **Khán Giả 3D & Âm Thanh Thực Tế (`Web Audio DSP + Real Impact Sample`)**:
  - Hơn 120 khán giả 3D (`InstancedMesh`) trên khán đài Bắc/Nam.
  - **Kiến trúc Master Bus, Stereo Pan & Arena Reverb**: Mọi SFX và ambient bed đi qua `masterGain -> DynamicsCompressorNode (-12dB, knee 18, ratio 6)` chống clipping/rè trên loa điện thoại (Honor X50), kèm `StereoPannerNode` (`[-0.72, 0.72]`) theo vị trí `ball.pos.x` và `ConvolverNode` tạo phản âm nhà thi đấu (~0.55s stereo decay).
  - **Tách bạch âm thanh Tay chạm bóng vs Banh chạm sàn**:
    + `playSpike` (tay đập bóng trên không): Xung vỗ da tay (`1750Hz` bandpass + highshelf + soft-clip), pop khoang khí nén (`205→68Hz`), cộng hưởng vỏ bóng (`280/460Hz`) và thump nhẹ khi đập mạnh (`≥ 82 km/h`). Các pha bỏ nhỏ (`action === 'spike' && !isSpikeActive`) phát âm thanh chạm ngón nhẹ (`playSet`).
    + `playFloorBounce` (banh chạm sàn sân đấu theo `evt.impactSpeed` thực tế, đơn vị `m/s`):
      - **Nảy cực nhẹ (`< 5.5 m/s`, `!forceLoud`)**: Chạm sàn gỗ nhẹ (`980Hz` + `145→78Hz`, `0.05s`), không phát mẫu, không gầm.
      - **Chạm sàn nhẹ / Bỏ nhỏ / Nảy phụ sau điểm (`5.5–14.0 m/s` hoặc `!allowSample`)**: Âm nảy bóng gỗ rỗng riêng biệt (`820–1020Hz` + `168→74Hz`), **không phát file mẫu đập mạnh**, không có tiếng gầm để bóng rơi nhẹ nghe tự nhiên.
      - **Đập sàn trung bình (`14.0–22.8 m/s`, `!forceLoud`)**: Phát ngẫu nhiên 1 trong 3 đoạn cắt chuẩn từ file mẫu thực tế (`/assets/aistudio/tieng_danh_bong_chuyen-www_tiengdong_com_dba729d0.mp3`) kết hợp cú đấm sàn gỗ (`142→48Hz`), cộng hưởng `175→72Hz` và `26%` reverb.
      - **Đập sàn uy lực / Sấm sét (`forceLoud || ≥ 22.8 m/s`)**: File mẫu hạ pitch tăng sức nặng (`0.94→0.90` + `lowshelf +4.5dB`) + sub-boom sâu (`150→38Hz`, `0.34–0.42s`) + lớp gầm sàn gỗ ấm (`triangle` + `lowpassed sawtooth` `115→44Hz` qua soft-clipping) + sóng chấn động sàn (`340→95Hz`) + `42%` reverb.
  - **Chống đè âm tại `awardPoint`**: Khi ghi điểm do bóng chạm sàn (`floor_hit`), còi trọng tài (`playWhistle`, trễ `0.24s`) và tiếng khán giả (`playTeamFanCheer`, trễ `0.28s`) nổ sau cú đập sàn để tiếng gầm vang lên trọn vẹn.
  - **Âm thanh khán giả, còi & động tác**: Pink Noise + glottal hum (`145/195/255Hz`) qua bộ lọc đa Formant giọng người, tiếng vỗ tay/trống cổ vũ 2 đội, còi hạt đậu (`2780/2910Hz` FM+AM `36Hz`), trượt sàn (`Q=20` sneaker squeak + body slide), chắn đôi (`double-transient`) và lưới/băng trên/ăng-ten.

---

## 7. Ghi Chú Sửa Lỗi Quan Trọng (Context Memory)
- **Phiên bản 4.2 · Giải Đấu Vô Địch 10 Đội, Km/h Bám Bóng & Sửa Chuẩn Replay**:
  + Xây dựng chế độ Giải Đấu 10 đội (`src/game/tournament.ts`, `src/components/TournamentModal.tsx`) theo 4 đặc điểm (`Tân binh` → `Thiên tài`, ví dụ *Thiên tài vs Thiên tài*), thể thức 15 điểm (cách 2, tối đa 21, 3 hiệp), loại trực tiếp 4 vòng kèm đặc cách nghỉ ngơi cho đội dư ở vòng lẻ, tự động hoán đổi màu áo/tên/chỉ số rig 3D từng đội.
  + Chuyển `km/h` từ header sang bám trực tiếp theo bóng 3D ở 60fps (`emitBallScreenPosition`), thu gọn thanh `REPLAY` xuống sát mép dưới không che sân, và sửa lỗi sai lệch tốc độ giữa pha đập thực (`94`) và nhãn Replay (`114`) bằng `lastHeroStrikeKmh` + cập nhật `bb.ball.speedKmh = sp` tức thì khi tiếp xúc bóng.
- **Phiên bản 4.1 · Nâng Cấp Âm Thanh Nhà Thi Đấu DSP, File Mẫu Va Chạm Sàn & Phân Loại Lực Chạm Thật**:
  + Xây dựng Master Bus qua `DynamicsCompressorNode`, Stereo Panning (`StereoPannerNode`) và `ConvolverNode` (~0.55s) chống rè loa điện thoại.
  + Tích hợp 3 lát cắt chuẩn từ `/assets/aistudio/tieng_danh_bong_chuyen-www_tiengdong_com_dba729d0.mp3` dành **riêng cho va chạm sàn lực trung bình & mạnh (`playFloorBounce`)**, tách bạch hoàn toàn với âm tay chạm bóng trên không (`playSpike` / `playSet` khi bỏ nhỏ).
  + Sửa lỗi bóng chạm sàn nhẹ vẫn phát tiếng như đập lực trong `VolleyballEngine.ts` & `audio.ts`: loại bỏ `peakSpeedThisRally` khỏi `floor_hit`, dùng đúng tốc độ chạm sàn vật lý `evt.impactSpeed` + trạng thái `isSpikeActive`, tách nhánh chạm nhẹ/bỏ nhỏ/nảy phụ `< 14.0 m/s` thành tiếng nảy gỗ nhẹ riêng (không dùng file mẫu, không gầm), và thêm độ trễ `0.24s / 0.28s` cho còi & khán giả khi `floor_hit` để tránh đè âm.
- **Phiên bản 4.0 · 4 Cấp Bậc AI (1–90), Swept-Check Chống Xuyên & Cân Bằng Thể Lực**:
  + Tích hợp hệ số 4 cấp bậc đặc điểm AI: Tân binh (1–30, 25%), Có kinh nghiệm (31–50, 40%), Chuyên nghiệp (51–70, 25%), Thiên tài (71–90, 10%) với phân phối `Math.pow(u, 1.1)`, `roleBias` rõ rệt (`+6 / -4`) và cân bằng chênh lệch trung bình tier giữa 2 đội ≤ 1 bậc.
  + Chuẩn hóa công thức ánh xạ chỉ số: `statNorm = (val - 1) / 89` áp dụng đồng bộ toàn bộ Behavior Tree và Engine; mở khóa nhảy phát bóng ở `statNorm(power) >= 0.60` (`>= 55`) và đập sấm sét ở `lastStrikePowerStat >= 62`.
  + Cân bằng thể lực: Lượng hồi tại `awardPoint` tỷ lệ theo `stamina` từng AI (10%–18%) thay vì cộng cứng 30%; nghỉ giữa Set hồi mạnh `+40%` (tối thiểu `85%`) và luân phiên giao bóng đầu Set; hạ ngưỡng thoát nằm sân cạn lực xuống `28%` giúp AI nhanh chóng đứng dậy thi đấu, tốc độ và sức bật giảm dần theo độ mệt mà không bị bất tử.
  + Swept-check va chạm bóng 60Hz: Chống xuyên mặt phẳng lưới X = 0 (nội suy `t = -prevX / (currX - prevX)` bắt lỗi ngoài ăng-ten ở mọi độ cao/ngoài biên không bẻ ngược vận tốc vào không khí, vá vùng mù mép dưới lưới `NET_BOTTOM - R`, bắt lỗi chui lưới, va chạm lưới chuẩn bán kính R = 0.105m) và sàn Y = R (bảo đảm gọi `floor_hit` cả khi `impactVy < 0.35`, ma sát lăn theo `Math.exp(-3.2 * subDt)` và tiếp đất góc sân `dx² + dz² ≤ R²`).
  + Sửa dấu xoáy Magnus topspin `sign(omega_z) = -sign(v_x)` chuẩn hóa lực kéo chúi xuống cho cả 2 sân, đồng bộ chiều xoay 3D (`rotation.z += spin.z * dt * 0.45`), làm mượt hệ số nảy sàn liên tục (0.52–0.78) và dập tắt rung nảy vi mô khi `point_end` với `|v_y| < 0.35`.
  + Thực thi nghiêm ngặt luật 2v2 cấm chạm 2 lần liên tiếp (Double Contact, trừ trường hợp sau pha Chắn bóng).
  + Đồng bộ dữ liệu Replay Ring Buffer 260 frames (`animPhase`, `poseTimer`, `landingTimer`, góc ngắn nhất `yaw`, `dt * playbackSpeed` và ghi trọn frame chạm cuối trước `captureHighlight`) giúp chuyển động vung tay đập, tiếp đất và chạy đà trong Replay khớp 100% với thực tế.
  + Tối ưu Cây Hành Vi: sửa `blockSequence` roll 1 lần/pha công kích + đúng nhịp nhảy chắn (kể cả chạm 2 nhảy sát lưới), chặn `receiveOrSetSequence` cướp chạm khi đang nhảy chắn trên không (`!isGrounded && pose === 'block'`), sửa `spikeAttackSequence` chặn `matchedContactY <= peakY - 0.08` và không đập `spike_whip` từ mặt đất dưới mép lưới, kích hoạt `landingTimer` cho mọi pha tiếp đất (`!wasGrounded && isGrounded`), và bắt sớm bóng lỗi bay nhanh sang sân ở `isDesignatedChaser`.
- **Fix đứng yên sau khi thua điểm**: Đồng bộ `touches` và `bb.phase` trước `stepBallPhysics()`.
- **Fix chạm lưới & cứu bóng bật lưới**: Phân tách `net_tape_cross` vs `net_tape_rebound`/`net_mesh`; chỉ xử thua ngay khi phát bóng chạm lưới hoặc đã hết lượt chạm (`activeTouches >= 3`), còn nếu `< 3` chạm thì đồng đội được phép cứu bóng bật ngược từ lưới.
- **Fix AI không chạm bóng lần 2**: Trong `receiveOrSetSequence`, chọn chế độ `bump` vs `set` linh hoạt theo độ cao thực tế của bóng (`< 1.48*scale` dùng cẳng tay đỡ chuyền 2), cho phép tay thích ứng độ cao (`adaptiveHandY`), xoay mặt hướng về bóng khi vào đà và chặn `spikeAttackSequence` cướp ngang chạm 2 trừ khi bóng sát lưới quá cao.
- **Fix nảy sàn sau điểm**: Giữ `ball.inPlay = true` khi chuyển sang `point_end` để bóng nảy và lăn theo vận tốc thật.
- **Fix hụt hitbox chủ công & đập toàn Out (v3.5)**: Dùng `solveExactBallisticShot` + khớp đỉnh nhảy & vùng quét vung tay đập.
- **Nâng cấp phòng thủ, trượt xa & loại bỏ quy luật thắng-thua luân phiên (v3.6)**: Sửa `isDesignatedChaser` không nhường bóng cho người vừa nhảy chắn/đang cooldown, giảm ma sát trượt xuống `exp(-2.15*dt)` kèm vận tốc trượt tới 12 m/s và vùng tay dài 1.15m, giảm sai số đọc hướng quá lố khiến trận đấu trước đó cứ "thắng rồi thua" kiểu side-out liên tục, bổ sung bọc lót sau tay đập & chấm điểm 9 vùng tấn công.
- **Thống nhất AI, đội hình Trước–Sau, mắt nhìn & sửa vật lý nhảy (v3.7)**: Gỡ bỏ `preferredRole === 'attacker'` khỏi `spikeAttackSequence`/`blockSequence` để đầu & đuôi đều đập thông minh; thêm `getDynamicSlot` chống lỗi 2 AI cùng đứng hàng trên; ưu tiên búng bóng gần (`<= 1.15m`) thay vì trượt oan tốn lực; quan sát `facingYaw` đối thủ để khai thác điểm mù & lỗi bỏ trống sân sau; tách `jump_windup` vs `jump_approach`, thêm `getBodyWeightFactor` + giới hạn biên chống nhảy văng khỏi sân.
- **Thêm chỉ số Chính xác, độ hiếm & bỏ spam góc chết 100% (v3.8)**: Thêm `accuracy` (trung bình max 80, hiếm lên tới 95) và `rollStatWithRarity` để mọi chỉ số càng cao càng hiếm; gỡ giới hạn ép trong sân `7.52/3.62` sau khi rải độ lệch hình chuông, thêm phạt rủi ro góc chết & bộ nhớ `lastSpikeTargetX/Z` chống spam 1 góc liên tục.
- **Fix lỗi AI bỏ vị trí lùi ra sau, bỏ bóng phía trước & chồng lên nhau**: Sửa `ballOnOurSide` để sau chạm 3 lập tức tách đội hình 1 Trước–1 Sau thay vì kéo cả 2 về `-4.75m`; bỏ vùng chết `cooldownTimer` (`0..0.08s`) trong `isDesignatedChaser`; giữ người đứng trước đón bóng rơi ngắn (`|ballPred.x| < 3.05`) không lùi ngược ra sau và thêm giãn cách chống 2 AI chồng lên nhau (`< 1.15m`).
- **Fix vị trí thanh thể lực HUD & cân bằng thể lực trâu 2x**: Gom cụm thể lực vào header trên cùng bên dưới bảng điểm với nhãn `ĐỘI LAM` (trái) / `ĐỘI ĐỎ` (phải) tránh trôi giữa sân; giảm ~50% mức tiêu hao thể lực toàn bộ động tác, bổ sung hồi phục liên tục theo thời gian thi đấu và hồi nhanh `+30%` cho cả 4 AI sau mỗi điểm kết thúc.
- **Fix lỗi chủ công đi chậm như hết thể lực dù thể lực đầy**: Gỡ xung đột đảo slot Trước–Sau tại `touches === 1` (`tacticalPositionAction`) từng ép chủ công quay đầu lùi về `4.85m` đúng lúc chuyền 2 chuẩn bị tung bóng lên; sửa `spikeAttackSequence` giữ tư thế `idle` thủ thế sẵn sàng khi đã vào đúng điểm chờ thay vì lê bước chậm dưới `peakProbe`, nâng ngưỡng `moveToward` (`> 1.35 m/s` mới kích hoạt `run`) và scale biên độ sải tay/chân trong `characterRig` theo tốc độ chạy thực tế.
- **Fix lỗi kẹt bộ đếm 3 lần chạm khiến AI đứng nhìn không nhận banh**: Trong `VolleyballEngine.onBallStrike`, trước đây chỉ reset `this.touchesA/B = 0` mà quên reset `bb.touchesA/B = 0`, khiến cuối frame dòng `this.touchesA/B = bb.touchesA/B` ghi đè lại số chạm cũ. Đã đồng bộ reset trực tiếp trên cả `bb` và engine khi chạm bóng, đồng thời xử lý cứu bóng chạm 3 thấp/trượt đưa thẳng qua lưới.
- **Cải tiến đập trên cao, chuẩn 3 chạm, khóa thủ sân dưới & cân bằng không bất tử (v3.9)**: Xóa `getDynamicSlot` cũ, thay bằng `getRoleHomePosition` + khóa `isDesignatedChaser` không cho hậu vệ bỏ sân dưới chạy lên lưới khi đối thủ còn đang chuyền bước 1/2 bên sân họ; chỉ cho `attacker` chắn lưới (`blockSequence`), còn `defender` luôn giữ sân dưới, chỉ lao lên đỡ hoặc hỗ trợ hất bóng chạm 2 cho Chủ công rồi lùi ngay về `5.05m`. Giữ chuẩn 3 chạm, chỉ 2 chạm khi bóng bật cao ≥ 2.88m sát lưới.

---

## 8. Cấu Trúc Thư Mục Mã Nguồn
- `/src/types/game.ts`: Kiểu dữ liệu trận đấu, AI, vật lý, replay.
- `/src/game/constants.ts`: Hằng số sân chuẩn, vật lý, thông số 4 nhân vật AI.
- `/src/game/audio.ts`: Bộ tổng hợp Web Audio DSP (Master Compressor, Convolver Reverb, Stereo Pan) + bộ phát mẫu va chạm sàn thực tế.
- `/src/game/physics.ts`: Vật lý bóng (Magnus, drag, lưới, sân, va chạm).
- `/src/game/behaviorTree.ts`: Cây hành vi 4 AI + chỉ số thể lực/sai số.
- `/src/game/characterRig.ts`: Dựng hình poly chi tiết & hệ thống animation khớp xương.
- `/src/game/courtBuilder.ts`: Dựng sân 3D, lưới động, cột, ăng-ten, khán đài, ánh sáng PBR.
- `/src/game/vfx.ts`: Hiệu ứng vệt bóng, sóng xung kích đập mạnh, hạt bụi trượt sân.
- `/src/game/replaySystem.ts`: Ghi và phát lại pha bóng ấn tượng.
- `/src/game/VolleyballEngine.ts`: Vòng lặp Three.js, trọng tài luật quốc tế, camera & state.
- `/src/game/tournament.ts`: Khởi tạo 10 đội, phân hạng 4 cấp bậc và điều phối nhánh đấu loại trực tiếp kèm đội dư đặc cách.
- `/src/components/GameHUD.tsx`: HUD tối ưu Honor X50 (tốc độ `km/h` bám bóng, tỉ số động, Replay gọn mép dưới, điều khiển).
- `/src/components/TournamentModal.tsx`: Giao diện chọn 4 đặc điểm giải đấu & bảng nhánh đấu trực tiếp 10 đội.
- `/src/components/GameBookModal.tsx`: Modal Quyển Sách (phiên bản tính năng, luật, chỉ số AI).
- `/public/assets/aistudio/tieng_danh_bong_chuyen-www_tiengdong_com_dba729d0.mp3`: File âm thanh mẫu va chạm bóng dùng cho cú đập chạm sàn trung bình/mạnh.
