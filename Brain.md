# Brain.md — Volley3D AI Arena (2v2 Autonomous Behavior Tree Volleyball)

> **Mục đích file**: Bộ nhớ ngữ cảnh kỹ thuật trung tâm cho dự án game bóng chuyền 3D 2v2. Mọi thay đổi kiến trúc, luật chơi, chỉ số AI, tọa độ 3D và tối ưu thiết bị đều được ghi chép tại đây để duy trì tính nhất quán khi phát triển lâu dài.

---

## 1. Tổng Quan & Mục Tiêu Thiết Kế
- **Thể loại**: 3D 2v2 Volleyball Spectator & Simulation (4 AI tự thi đấu qua Behavior Tree).
- **Thiết bị mục tiêu**: Android Honor X50 (màn hình AMOLED tỷ lệ dọc/ngang, cảm ứng chạm 44px+, GPU Adreno/tối ưu WebGL).
- **UI/HUD Philosophy**: Tối giản tuyệt đối — không chữ rác, không thẻ thừa che sân. Chỉ giữ bảng điểm thu gọn, hiển thị tốc độ bóng nhỏ gọn (`km/h`), nút camera, replay, âm thanh, và **icon Quyển Sách** chứa toàn bộ tính năng/luật/chỉ số theo phiên bản.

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
   - Đấu **2 hiệp chính** (thắng 1 hiệp khi đạt **8 điểm**, cách biệt tối thiểu **2 điểm**; ví dụ 8–6, 9–7, tối đa 12 điểm nếu kéo dài).
   - Nếu hòa **1–1** sau 2 hiệp chính → Tự động đấu **Hiệp Quyết Thắng (Set 3 Tie-break)** chạm 8 điểm (cách 2) để phân định thắng thua rõ ràng.
2. **Tính điểm Rally Point**: Mọi pha bóng kết thúc đều có điểm cho đội thắng pha và quyền giao bóng.
3. **Giới hạn 3 lần chạm (FIVB 2v2)**:
   - Mỗi đội được tối đa **3 lần chạm** trước khi đưa bóng qua lưới.
   - **Chạm chắn (Block) ĐƯỢC TÍNH là lần chạm thứ 1** trong luật 2v2 quốc tế; người chắn vẫn được phép chạm bóng lần 2 ngay sau pha chắn.
   - Ngoài trường hợp chắn bóng, 1 cầu thủ không được chạm bóng 2 lần liên tiếp (Double Contact Fault).
4. **Lỗi vi phạm**:
   - Bóng chạm đất trong sân (tính cả vạch biên nếu bóng chiếu xuống chạm mép ngoài vạch).
   - Bóng ra ngoài sân (`|X| > 8 + R` hoặc `|Z| > 4 + R`).
   - Bóng chạm ăng-ten, cột lưới, hoặc bay ngoài khoảng giữa 2 ăng-ten khi qua mặt phẳng lưới (`X = 0`).
   - Bóng chui dưới lưới (`Y < 1.43m` khi qua `X = 0`).
   - Quá 3 chạm (`touches > 3`).
   - Lỗi qua sân / chạm lưới (Net Fault) khi AI vượt qua vạch giữa sân quá sâu hoặc va vào thân lưới.

---

## 4. Kiến Trúc Vật Lý Bóng (60Hz Fixed Timestep)
- **Trọng lực**: `g = -9.81 m/s²`.
- **Lực cản không khí (Air Drag)**: Tỷ lệ bình phương vận tốc `F_drag = -k_d * |v| * v`.
- **Hiệu ứng Magnus (Xoáy bóng)**:
  - Khi đập bóng tạo `topspin` (xoáy tới quanh trục Z), lực Magnus kéo bóng chúi nhanh xuống sân đối phương: `a_magnus = k_m * (omega × v)`.
  - Giao bóng nổi (`float serve`) có nhiễu khí động học nhẹ theo hàm sin tần số thấp khiến bóng lắc khó đoán.
- **Va chạm lưới đàn hồi & Lỗi chạm lưới**:
  - Phân biệt rõ `net_tape_cross` (sượt mép băng trên rồi rơi sang sân đối phương — hợp lệ), `net_tape_rebound` (bật ngược về sân mình) và `net_mesh` (chạm thân lưới `1.43m–2.37m`).
  - Khi giao bóng hoặc tấn công chạm thân lưới (`net_mesh`) hay bật ngược không qua lưới -> **xử thua điểm ngay lập tức (`awardPoint`)**, không cho phép tự cứu bóng giao lỗi hoặc đánh chạm 4.
- **Vật lý nảy sàn thực tế theo vận tốc chạm**:
  - Giữ `ball.inPlay = true` sau khi `floor_hit` kết thúc pha bóng để bóng tiếp tục nảy và lăn tự nhiên trong giai đoạn `point_end`.
  - Hệ số nảy (`restitution`) thay đổi theo lực chạm dọc: chạm nhẹ (`< 3.8 m/s`) nảy khẽ `0.54`, trung bình `0.68`, đập mạnh (`>= 9.2 m/s`) nảy cao `0.78` kèm xoáy tới (`spin.z`) đá bóng vọt về phía trước.

---

## 5. Hệ Thống AI Cây Hành Vi (Behavior Tree) & Chỉ Số Cân Bằng (v3.9)
Xóa bỏ lối chia slot ngẫu nhiên cũ; cả 4 AI giờ có **vị trí và vai trò riêng biệt hỗ trợ nhau (`getRoleHomePosition`)** và luôn tự động quay về đúng vị trí cũ ngay sau khi đập hoặc hỗ trợ:
- **Chủ Công (`attacker` — #7 M. Khôi, #9 T. Kiệt)**: Giữ hàng trên (`|X| ~ 2.15m`), chắn lưới chính khi đối thủ tấn công (`|X| ~ 1.10m`), đón bóng ngắn sát lưới; khi đồng đội hất bóng lên cao thì chạy đà nhảy hết tầm đập uy lực trên cao (`2.95m–3.55m`), **đập xong lập tức quay lại vị trí hàng trên chắn/hỗ trợ**.
- **Hậu Vệ · Chuyền 2 (`defender` — #12 H. Đăng, #3 G. Bảo)**: Giữ sân sau (`|X| ~ 5.05m`), ưu tiên đỡ bước 1 giao/đập (với độ nảy bước 1 yếu & thấp thực tế `~1.48–1.56m`), lao lên **hất banh cao chạm 2 (`~3.8–4.4m` vượt đỉnh lưới 2.43m)** cho Chủ công đập, sau đó **lùi ngay về sân sau bọc lót**.
- **Cây hành vi (`Selector -> Sequence`)**:
  1. `ServeSequence`: Chạy ra sau vạch cuối sân (`|X| = 8.4m`) -> tung bóng -> nhảy giao / giao nổi / ném bổng chiến thuật.
  2. `EmergencyDiveSequence`: Chỉ kích hoạt khi bóng **thật sự vượt ngoài tầm chạy thường** (`dist >= 1.98m` và `dist > runnableReach + 0.16m`), chấp nhận đốt mạnh thể lực để trượt cứu bóng xa `1.8m–4.35m` với vùng bắt dọc sải tay (`0.20m–1.15m`). Nếu bóng nằm ngay sát người (`<= 1.15m`), AI đỡ bước 1 thấp gọn với mức hao thể lực thấp.
  3. `BlockSequence`: Chủ công chủ động bám sát tay đập đối phương (`sprintBoost 1.22`), bật nhảy thẳng đứng (`standing` jump) đúng nhịp công kích, kết hợp `Stuff Block` và `Soft Block`.
  4. `SpikeAttackSequence`: Khớp nhảy hết tầm đón điểm rơi của quả **hất banh cao chạm 2** (`matchedContactY` lên tới `3.55m`); khi tiếp xúc bóng trên cao (`>= 2.95m`), `heightAdvantage` rút ngắn thời gian bay (`spikeFlight`) và tăng xoáy topspin giúp cú đập cắm dốc cực mạnh (95–128 km/h). Quan sát **hướng mắt (`facingYaw`)**, tư thế đối thủ để đánh vào điểm mù hoặc lốp sâu khi đối thủ bỏ sân sau; giữ độ phân tán thực tế theo chỉ số **`accuracy`** và chống spam lặp 1 góc (`lastSpikeTargetX/Z`).

- **Chỉ số, Phân Phối Độ Hiếm & Kết Quả Hoàn Toàn Do Trình Độ AI (v3.8)**:
  - 6 chỉ số (`power`, `jump`, `speed`, `stamina`, `defense`, `accuracy`) thang `60–95` dùng hàm `rollStatWithRarity`: mức chuẩn cân bằng (`accuracy` trung bình tối đa **80** ở cả 4 AI), chỉ có tỷ lệ hiếm (`~11%`) bứt phá lên vùng cao tới **95** với đường cong lũy thừa `Math.pow(u, 2.6)` (càng sát 95 càng cực hiếm).
  - Loại bỏ quy luật luân phiên giao bóng cứng giữa các hiệp (`firstServerSet1` chuẩn xác) và giảm sai số mù của hậu vệ (`readTimer 25–140ms`), giúp kết quả thắng/thua hoàn toàn dựa trên phong độ & năng lực thực chiến của AI trong trận.
  - **Thể lực trâu 2x & Hồi phục linh hoạt trên HUD (`energy` 0–100%)**: Cụm thể lực gắn ngay dưới thanh tỉ số theo đúng vị trí đội (`ĐỘI LAM` trái / `ĐỘI ĐỎ` phải). Hao tổn mọi hành động giảm 50% (chạy, nhảy, đập, cứu bóng) giúp bền bỉ gấp đôi; hồi phục liên tục theo thời gian trong trận (kể cả khi di chuyển nhẹ & nghỉ giữa pha) và **hồi nhanh +30% cho tất cả 4 AI ngay khi xong mỗi trái điểm (`awardPoint`)**; cạn 0% -> gục nằm sân hồi tới `>= 88%`.

---

## 6. Hệ Thống Replay, Khán Giả 3D, Âm Thanh Thực Tế & Mô Hình
- **Replay Ring Buffer**: Lưu 260 frames (~4.3 giây ở 60Hz).
- **Nhân vật 3D Đa Khớp Poly Cao, Vật Lý Cân Nặng & Nhảy Kép (v3.7)**: Nâng cấp lên hệ xương đầy đủ (`pelvis -> waist -> torso -> neck -> headGroup`, 4 khớp tay `clavicle -> arm -> forearm -> hand`, 3 khớp chân `thigh -> shin -> foot`) với hình khối poly mịn. Tách riêng 2 animation **Nhảy Tại Chỗ (`jump_windup`)** (thân thẳng cân bằng, co gối đối xứng theo `velY`) và **Nhảy Chạy Đà (`jump_approach`)** (người chúi theo `horizSpeed`, sải chân bất đối xứng xoắn hông lấy đà), cân bằng quán tính ngang trên không theo hệ số cân nặng (`getBodyWeightFactor`), lực cản khí động (`exp(-1.65*dt)`), và khóa biên giới hạn sân (`maxOuterX`, `maxOuterZ`, lưới `±0.38`) ngăn AI nhảy văng khỏi sân. `updateCharacterPose` nhận đủ `horizSpeed` và `velY` cả khi thi đấu thực lẫn phát lại Replay.
- **Khán Giả 3D & Âm Thanh Phi Điện Tử (Web Audio Acoustics)**:
  - Hơn 120 khán giả 3D (`InstancedMesh`) trên khán đài Bắc/Nam.
  - **Âm thanh khán giả**: Pink Noise qua bộ lọc Formant giọng người & vỗ tay tự nhiên, loại bỏ hoàn toàn tiếng rè đài radio hay sóng điện tử.
  - **Âm thanh gầm sàn 3 cấp độ (`playFloorBounce`)**: Gầm Nhỏ (`< 5.5 m/s`), Gầm Trung Bình (`5.5–10.8 m/s`), Gầm To (`>= 10.8 m/s` hoặc đập sấm sét), kết hợp xung da-sàn `16–25ms`, màng khí nén, hốc khí `950Hz` và phản âm nhà thi đấu.

## 7. Ghi Chú Sửa Lỗi Quan Trọng (Context Memory)
- **Fix đứng yên sau khi thua điểm**: Đồng bộ `touches` và `bb.phase` trước `stepBallPhysics()`.
- **Fix chạm lưới không tính thua**: Phân tách `net_tape_cross` vs `net_tape_rebound`/`net_mesh`, cấm AI cứu bóng giao của đội mình và cấm đuổi chạm 4; `net_mesh` hoặc giao bóng chạm lưới xử thua ngay.
- **Fix AI không chạm bóng lần 2**: Trong `receiveOrSetSequence`, chọn chế độ `bump` vs `set` linh hoạt theo độ cao thực tế của bóng (`< 1.48*scale` dùng cẳng tay đỡ chuyền 2), cho phép tay thích ứng độ cao (`adaptiveHandY`), xoay mặt hướng về bóng khi vào đà và chặn `spikeAttackSequence` cướp ngang chạm 2 trừ khi bóng sát lưới quá cao.
- **Fix nảy sàn sau điểm**: Giữ `ball.inPlay = true` khi chuyển sang `point_end` để bóng nảy và lăn theo vận tốc thật.
- **Fix hụt hitbox chủ công & đập toàn Out (v3.5)**: Dùng `solveExactBallisticShot` + khớp đỉnh nhảy & vùng quét vung tay đập.
- **Nâng cấp phòng thủ, trượt xa & loại bỏ quy luật thắng-thua luân phiên (v3.6)**: Sửa `isDesignatedChaser` không nhường bóng cho người vừa nhảy chắn/đang cooldown, giảm ma sát trượt xuống `exp(-2.15*dt)` kèm vận tốc trượt tới 12 m/s và vùng tay dài 1.15m, giảm sai số đọc hướng quá lố khiến trận đấu trước đó cứ "thắng rồi thua" kiểu side-out liên tục, bổ sung bọc lót sau tay đập & chấm điểm 9 vùng tấn công.
- **Thống nhất AI, đội hình Trước–Sau, mắt nhìn & sửa vật lý nhảy (v3.7)**: Gỡ bỏ `preferredRole === 'attacker'` khỏi `spikeAttackSequence`/`blockSequence` để đầu & đuôi đều đập thông minh; thêm `getDynamicSlot` chống lỗi 2 AI cùng đứng hàng trên; ưu tiên búng bóng gần (`<= 1.15m`) thay vì trượt oan tốn lực; quan sát `facingYaw` đối thủ để khai thác điểm mù & lỗi bỏ trống sân sau; tách `jump_windup` vs `jump_approach`, thêm `getBodyWeightFactor` + giới hạn biên chống nhảy văng khỏi sân.
- **Thêm chỉ số Chính xác, độ hiếm & bỏ spam góc chết 100% (v3.8)**: Thêm `accuracy` (trung bình max 80, hiếm lên tới 95) và `rollStatWithRarity` để mọi chỉ số càng cao càng hiếm; gỡ giới hạn ép trong sân `7.52/3.62` sau khi rải độ lệch hình chuông, thêm phạt rủi ro góc chết & bộ nhớ `lastSpikeTargetX/Z` chống spam 1 góc liên tục.
- **Fix lỗi AI bỏ vị trí lùi ra sau, bỏ bóng phía trước & chồng lên nhau**: Sửa `ballOnOurSide` để sau chạm 3 lập tức tách đội hình 1 Trước–1 Sau thay vì kéo cả 2 về `-4.75m`; bỏ vùng chết `cooldownTimer` (`0..0.08s`) trong `isDesignatedChaser`; giữ người đứng trước đón bóng rơi ngắn (`|ballPred.x| < 3.05`) không lùi ngược ra sau và thêm giãn cách chống 2 AI chồng lên nhau (`< 1.15m`).
- **Fix vị trí thanh thể lực HUD & cân bằng thể lực trâu 2x**: Gom cụm thể lực vào header trên cùng bên dưới bảng điểm với nhãn `ĐỘI LAM` (trái) / `ĐỘI ĐỎ` (phải) tránh trôi giữa sân; giảm ~50% mức tiêu hao thể lực toàn bộ động tác, bổ sung hồi phục liên tục theo thời gian thi đấu và hồi nhanh `+30%` cho cả 4 AI sau mỗi điểm kết thúc.
- **Fix lỗi chủ công đi chậm như hết thể lực dù thể lực đầy**: Gỡ xung đột đảo slot Trước–Sau tại `touches === 1` (`tacticalPositionAction`) từng ép chủ công quay đầu lùi về `4.85m` đúng lúc chuyền 2 chuẩn bị tung bóng lên; sửa `spikeAttackSequence` giữ tư thế `idle` thủ thế sẵn sàng khi đã vào đúng điểm chờ thay vì lê bước chậm dưới `peakProbe`, nâng ngưỡng `moveToward` (`> 1.35 m/s` mới kích hoạt `run`) và scale biên độ sải tay/chân trong `characterRig` theo tốc độ chạy thực tế.
- **Fix lỗi kẹt bộ đếm 3 lần chạm khiến AI đứng nhìn không nhận banh**: Trong `VolleyballEngine.onBallStrike`, trước đây chỉ reset `this.touchesA/B = 0` mà quên reset `bb.touchesA/B = 0`, khiến cuối frame dòng `this.touchesA/B = bb.touchesA/B` ghi đè lại số chạm cũ (nếu đội đó vừa đánh đủ 3 chạm ở pha trước rồi nhận bóng lại, `isDesignatedChaser` thấy `touches >= 3` nên cả 2 AI đứng nhìn bóng rơi, hoặc kẹt ở `touches === 2` khiến chủ công chạy chậm sai pha). Đã đồng bộ reset trực tiếp trên cả `bb` và engine khi chạm bóng, đồng thời xử lý cứu bóng chạm 3 thấp/trượt đưa thẳng qua lưới.
- **Cải tiến đập trên cao, chuẩn 3 chạm, khóa thủ sân dưới & cân bằng không bất tử (v3.9)**: Xóa `getDynamicSlot` cũ, thay bằng `getRoleHomePosition` + khóa `isDesignatedChaser` không cho hậu vệ bỏ sân dưới chạy lên lưới khi đối thủ còn đang chuyền bước 1/2 bên sân họ; chỉ cho `attacker` chắn lưới (`blockSequence`), còn `defender` (chỉ số thủ `86`) luôn giữ sân dưới, chỉ lao lên đỡ hoặc hỗ trợ hất bóng chạm 2 cho Chủ công (lực tay khủng `86`, bật nhảy `84`) rồi lùi ngay về `5.05m` khi không còn bóng bên sân. Chỉ cho phép 2 chạm khi bóng chạm 1 bật cao `>= 2.88m` sát lưới, còn lại luôn giữ đủ 3 chạm. Cân bằng đối xứng chỉ số 2 đội (`baseStats`), tinh chỉnh tốc độ chạy (`4.75–6.90 m/s`), tầm trượt cứu (`<= 3.55m`), độ trễ đọc hướng (`55–210ms`) và xác suất tưng banh trước cú đập uy lực (`>= 84 km/h`) để thắng thua hoàn toàn công bằng trong trận.

---

## 7. Cấu Trúc Thư Mục Mã Nguồn
- `/src/types/game.ts`: Kiểu dữ liệu trận đấu, AI, vật lý, replay.
- `/src/game/constants.ts`: Hằng số sân chuẩn, vật lý, thông số 4 nhân vật AI.
- `/src/game/audio.ts`: Bộ tổng hợp âm thanh Web Audio API.
- `/src/game/physics.ts`: Vật lý bóng (Magnus, drag, lưới, sân, va chạm).
- `/src/game/behaviorTree.ts`: Cây hành vi 4 AI + chỉ số thể lực/sai số.
- `/src/game/characterRig.ts`: Dựng hình poly chi tiết & hệ thống animation khớp xương.
- `/src/game/courtBuilder.ts`: Dựng sân 3D, lưới động, cột, ăng-ten, khán đài, ánh sáng PBR.
- `/src/game/vfx.ts`: Hiệu ứng vệt bóng, sóng xung kích đập mạnh, hạt bụi trượt sân.
- `/src/game/replaySystem.ts`: Ghi và phát lại pha bóng ấn tượng.
- `/src/game/VolleyballEngine.ts`: Vòng lặp Three.js, trọng tài luật quốc tế, camera & state.
- `/src/components/GameHUD.tsx`: HUD tối ưu Honor X50 (tốc độ bóng, tỉ số, điều khiển).
- `/src/components/GameBookModal.tsx`: Modal Quyển Sách (phiên bản tính năng, luật, chỉ số AI).
