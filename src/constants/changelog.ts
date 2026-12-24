export const APP_VERSION = 'v0.15.2';
export const CURRENT_PATCH = 'PATCH 15C';

export interface PatchEntry {
  patch: string;
  version: string;
  titleTh: string;
  titleEn: string;
  notesTh: string[];
  notesEn: string[];
}

export const CHANGELOG: PatchEntry[] = [
  {
    patch: 'PATCH 15C',
    version: 'v0.15.2',
    titleTh: 'ออกแบบการ์ดป้ายสถานีใหม่ให้มีมิติ จัดชื่อสถานีตรงกลาง & เพิ่มข้อมูล Wayfinding',
    titleEn: 'Redesigned dimensional centered station signboard card with live info & directions',
    notesTh: [
      'ปรับการ์ดป้ายสถานี (ก่อนกดเช็ครายละเอียด) ให้มีหัวแถบสีไล่เฉดพร้อมลวดลายบาง ๆ, ป้ายสถานะเปิด/ปิดแบบจุดเรืองแสง และไอคอนโหมดการเดินทาง',
      'จัดรหัส/หมายเลขสถานีแบบวงกลมมีเงา และชื่อสถานีภาษาไทย–อังกฤษไว้ตรงกลางการ์ดให้เด่นเหมือนป้ายสถานีจริง',
      'เพิ่มแถบชี้ทิศทางสถานีข้างเคียง (← ก่อนหน้า | ถัดไป →), แถบสรุป 3 ช่อง (รถออกถัดไป, ระดับทาง ยกระดับ/พื้นดิน/ใต้ดิน, จำนวนสาย/จุดเชื่อม) และรายการสายที่ผ่าน',
    ],
    notesEn: [
      'Redesigned the station signpost preview card with a textured gradient header band, live glowing open/closed dot, and transit mode/system indicator',
      'Centered the elevated circular station/route badge and bold Thai/English station name like a real transit signboard',
      'Added a Prev ← | → Next wayfinding direction strip, 3-tile live info strip (next departure, track grade, connections), and crisp line/transfer chips',
    ],
  },
  {
    patch: 'PATCH 15B',
    version: 'v0.15.1',
    titleTh: 'หมายเลขสายแบบวงกลม (สูงสุด 4 ตัวอักษร ไทย/อังกฤษ/เลข) & แผนภาพแนวตั้งสไตล์ Wayfinding',
    titleEn: 'Circular line number badge (up to 4 TH/EN/digit chars) & wayfinding transfer pills',
    notesTh: [
      'เพิ่มช่อง “หมายเลขสาย” (routeNumber) รองรับสูงสุด 4 ตัวอักษร ทั้งตัวเลข ไทย และอังกฤษ เช่น 4A, 7ก, 511, 1234 ใช้ได้กับทุกโหมดการเดินทาง',
      'แสดงหมายเลขสายเป็นป้ายวงกลมสีประจำสาย (ตัดสีตัวอักษรอัตโนมัติ) ในแถบสายด้านซ้าย, หน้ารายละเอียดสาย, การ์ดสถานี และตารางเดินรถ',
      'ปรับจุดเชื่อมในแผนภาพแนวตั้งเป็นป้ายสไตล์ Wayfinding คมชัด (เลิกใช้ลูกศรซ้ายขวาเทาจาง) บอกชัดเจนว่าเชื่อมกับสายอะไรและสถานีไหนของสายนั้น',
    ],
    notesEn: [
      'Added optional line/route number (up to 4 characters supporting digits, Thai, and English e.g. 4A, 7ก, 511) across all transit modes',
      'Displayed as a circular color badge with auto-contrast text in LineSidebar, RouteInspector, StationCard, and TimetableModal',
      'Upgraded vertical line schematic transfers into bold, high-contrast wayfinding pills showing both the connected line and exact station name/code (replacing faint gray arrows)',
    ],
  },
  {
    patch: 'PATCH 15A',
    version: 'v0.15.0',
    titleTh: 'ขบวนรถวิ่งถึงปลายทางก่อนหาย, ตารางเวลารถไฟกำหนดเอง, ป้ายสถานีก่อนดูรายละเอียด & แก้ Legend บังในโหมดเต็มจอ',
    titleEn: 'Graceful terminus draining, custom train schedules, station signpost card & fullscreen legend fix',
    notesTh: [
      'เมื่อหมดเวลาเดินรถหรือปิดเส้นทาง ขบวนรถ/เรือที่กำลังวิ่งอยู่จะเดินทางต่อจนถึงสถานีปลายทางก่อน แล้วจึงหายไป (ไม่หายกลางทาง)',
      'เพิ่มตารางเที่ยวรถแบบกำหนดเวลาออกต้นทาง → เวลาถึงปลายทาง (รองรับเลขขบวน/ชื่อเที่ยวและคำนวณระยะเวลาอัตโนมัติ) โดยแสดงเด่นสำหรับสายรถไฟ (Train)',
      'เมื่อคลิกสถานีบนแผนที่ จะแสดงการ์ดป้ายสถานีก่อน พร้อมปุ่ม “เช็ครายละเอียด” เพื่อเปิดหน้าต่างแก้ไขเต็มรูปแบบ',
      'แก้ไขตำแหน่งกล่องสัญลักษณ์ Legend ในโหมด Fullscreen ให้เลื่อนหลบเมื่อเปิดแถบสายด้านซ้าย',
    ],
    notesEn: [
      'Vehicles already in transit now finish their trip to the terminus before despawning when service hours end or a line suspends',
      'Added custom origin-departure to destination-arrival scheduled trips (with optional train label and auto-computed duration), highlighted for train lines in TimetableModal',
      'Clicking a station now shows a compact station signpost card first with a "Check Details" button to open the full editor',
      'Fixed NetworkLegend shifting cleanly to the right of the left sidebar drawer when opened in fullscreen mode',
    ],
  },
  {
    patch: 'PATCH 14F',
    version: 'v0.14.5',
    titleTh: 'ตัดช่วงเดินรถเมื่อสถานีต้นทาง/ปลายทางปิด (เลื่อนสถานีถัดไปเป็นต้น/ปลายแทน)',
    titleEn: 'Short-turn service to next open station when origin or destination closes',
    notesTh: [
      'เพิ่มฟังก์ชัน getActiveLineSpan เพื่อตัดเฉพาะช่วงสถานีต้นทางหรือปลายทางที่ปิดให้บริการ และเลื่อนสถานีเปิดถัดไปมาเป็นต้นทาง/ปลายทางแทน',
      'บนแผนที่: หรี่สีเฉพาะช่วงปลายที่ปิด ส่วนช่วงที่ยังเปิดเดินรถได้ตามปกติ และขบวนรถจะวิ่งกลับตัวเฉพาะในกรอบสถานีที่เปิด',
      'ซิงค์ป้ายสถานะ “ตัดช่วง” / “ปิดเส้นทาง” (เมื่อเหลือสถานีเปิดไม่ถึง 2 แห่ง) ในแถบสายด้านซ้าย, แผนผังแนวตั้ง และตารางเดินรถ',
    ],
    notesEn: [
      'Added getActiveLineSpan to trim closed station(s) from the origin and/or destination ends and shift effective termini inward to the next open station',
      'On the map: only the closed end segment(s) are dimmed while the remaining route stays bright and live vehicles turn around inside the active span',
      'Synced "Short-turn" and "Suspended" (when fewer than 2 open stations remain) indicators in LineSidebar, RouteInspector vertical schematic, and TimetableModal',
    ],
  },
  {
    patch: 'PATCH 14E',
    version: 'v0.14.4',
    titleTh: 'เว้นว่างช่อง “รหัส / ตัวย่อ” เมื่อสร้างสายและสถานีใหม่',
    titleEn: 'Leave code / abbreviation blank by default for new lines and stations',
    notesTh: [
      'ยกเลิกการเติมรหัสอัตโนมัติ (เช่น MET, S1, หรือรหัสสาย+เลข) เมื่อสร้างสายใหม่, สถานีอิสระ และสถานีบนสาย ให้เว้นว่างไว้พิมพ์เองได้สะดวก',
      'เพิ่มข้อความ placeholder “เว้นว่างได้” ในช่องรหัสสถานีของการ์ดสถานี',
    ],
    notesEn: [
      'Stopped auto-filling codes (e.g., MET, S1, or lineCode+number) when creating new lines, standalone stations, or on-line stations so users can leave them blank or type immediately',
      'Added an "Optional" placeholder to the station code input in StationCard',
    ],
  },
  {
    patch: 'PATCH 14D',
    version: 'v0.14.3',
    titleTh: 'ปิดเส้นทางอัตโนมัติเมื่อสถานีต้นทางหรือปลายทางปิด (สถานีระหว่างไม่ปิดสาย)',
    titleEn: 'Auto-suspend route when origin or destination station is closed',
    notesTh: [
      'เพิ่มฟังก์ชัน isLineClosedByTerminus เพื่อตรวจเฉพาะสถานีต้นทาง (แรกสุด) และปลายทาง (สุดท้าย) ของสาย หากปิดให้บริการตามสถานะหรือช่วงเวลา จะปิดเส้นทางนั้นทันที (หยุดวิ่งรถ, หรี่สีเส้นบนแผนที่ และแสดงป้าย "ปิดเส้นทาง")',
      'หากสถานีที่ปิดเป็นสถานีระหว่างทาง เส้นทางจะยังคงเปิดให้บริการตามปกติ',
      'ซิงค์สถานะปิดเส้นทางในแผนที่, แถบสายด้านซ้าย, แผนผังแนวตั้ง, ตัวนับขบวนรถที่วิ่งอยู่ และหน้าต่างตารางเดินรถ',
    ],
    notesEn: [
      'Added isLineClosedByTerminus checking only the origin (first) and destination (last) stations — when either is closed, the route is suspended (vehicles stop, line dims on map, and a "Suspended" badge appears)',
      'Closed intermediate stations do NOT close or suspend the route',
      'Synced suspended route status across TransitMap, LineSidebar, RouteInspector vertical schematic, running vehicle KPI, and TimetableModal',
    ],
  },
  {
    patch: 'PATCH 14C',
    version: 'v0.14.2',
    titleTh: 'ปรับสีตัวอักษรป้ายตัวย่อสายอัตโนมัติ (รองรับสีขาวและสีโทนสว่าง)',
    titleEn: 'Auto contrast text & subtle border for white/light line-code badges',
    notesTh: [
      'เพิ่มตัวคำนวณความสว่างสี (relative luminance) ใน badge ตัวย่อสายทุกจุด (แถบซ้าย, หน้ารายละเอียดสาย, การ์ดสถานี, แผนผังแนวตั้ง และตารางเดินรถ) ให้ใช้ตัวอักษรสีเข้ม (#0f172a) บนพื้นหลังโทนขาว/สว่าง/เหลือง',
      'เพิ่มกรอบบาง ๆ รอบป้ายตัวย่อเมื่อพื้นหลังเป็นสีขาวหรือสว่างมาก เพื่อให้มองเห็นขอบเขตป้ายชัดเจนในทุกธีม',
      'ปรับไอคอนธงเรือในชิปสายบนการ์ดสถานีให้เปลี่ยนสีตามความคมชัดของพื้นหลังอัตโนมัติ',
    ],
    notesEn: [
      'Added relative-luminance contrast helper for all line-code badges (sidebar, route inspector, station card, vertical schematic, and timetable modal) to switch text to dark (#0f172a) on white/light/yellow colors',
      'Added a subtle inset border on very light/white badges so their bounds remain clear across themes',
      'Updated ferry flag icon fallback color in StationCard chips to match background contrast',
    ],
  },
  {
    patch: 'PATCH 14B',
    version: 'v0.14.1',
    titleTh: 'ปรับตารางเดินรถ “รถกระป๋อง” ให้เปิดถึงเที่ยงคืน (06:00–00:00)',
    titleEn: 'Extended Subaru Feeder (รถกระป๋อง) service hours to midnight',
    notesTh: [
      'ปรับเวลาเที่ยวสุดท้ายของรถกระป๋อง (subaru) จาก 21:30 เป็น 00:00 (เที่ยงคืน) พร้อมปรับช่วงเวลาดึกเริ่ม 21:00 น.',
    ],
    notesEn: [
      'Extended Subaru Feeder (subaru) last departure from 21:30 to 00:00 (midnight) and moved late-night headway start to 21:00',
    ],
  },
  {
    patch: 'PATCH 14A',
    version: 'v0.14.0',
    titleTh: 'หมุดดัดเส้นเชื่อมสถานี, กำหนดเวลาเปิด–ปิดรายสถานี & แสดงสถานีเชื่อมในแผนผังแนวตั้ง',
    titleEn: 'Transfer-link waypoints, per-station operating hours & interchange badges in vertical schematic',
    notesTh: [
      'รองรับการปัก “หมุด” ดัดโค้งบนเส้นเชื่อมระหว่างสถานี (Transfer Links) ได้เหมือนเส้นสายรถไฟฟ้า (คลิกบนเส้นประในโหมดหมุด, ลากย้าย, คลิกขวาลบ)',
      'เพิ่มการตั้งค่าสถานะและเวลาเปิด–ปิดรายสถานีในการ์ดสถานี (ตามเวลาสาย / กำหนดเวลาเอง HH:MM–HH:MM / ปิดให้บริการชั่วคราว) พร้อมแสดงสถานะปิดบนแผนที่ตามนาฬิกา 24 ชม.',
      'แสดงสายและสถานีเชื่อมต่อทั้งหมด (ทั้งแบบสถานีเดียวกันและทางเดินเชื่อมแบบ 2/3) ในแผนผังสายแนวตั้งทางขวา',
    ],
    notesEn: [
      'Added curve waypoint support on dashed walking-transfer connectors (click in Waypoint mode to add, drag to bend, right-click to delete)',
      'Added per-station service status & custom open/close hours (Line schedule / Custom HH:MM–HH:MM / Temporarily closed) with live closed cues on the map',
      'Displayed all connecting lines and linked transfer stations directly inside the vertical transit-line schematic',
    ],
  },
  {
    patch: 'PATCH 13B',
    version: 'v0.13.1',
    titleTh: 'ปรับช่องชานชาลา & ประตูเปิดให้เหมาะกับชนิดรถจริง',
    titleEn: 'Mode-appropriate platform & door-side controls',
    notesTh: [
      'รถไฟ / รถไฟฟ้า / รถราง: แสดงชานชาลา + ฝั่งประตูเปิด (ซ้าย / ขวา / ทั้งสองฝั่ง) ครบทั้งขาไปและขากลับ',
      'เรือ: แสดงเฉพาะ “ท่า / โป๊ะ” (ไม่มีฝั่งประตูซ้าย/ขวา)',
      'รถเมล์: แสดงเฉพาะ “ป้าย / ช่องจอด” (ไม่มีฝั่งประตูซ้าย/ขวา)',
      'รถตู้ / รถสองแถว / รถแดง / รถกระป๋อง / รถป๊อป: ซ่อนช่องชานชาลาและประตูซ้าย–ขวา แสดงเป็นจุดจอด/วินตามจริง',
    ],
    notesEn: [
      'Rail modes (Train/Metro/Tram): full Platform + Door side (left/right/both) for both directions',
      'Ferry: Pier / Dock only (no door-side dropdown)',
      'Bus: Stop / Bay only (no door-side dropdown)',
      'Local road modes (Van, Songthaew, Red Truck, Subaru, Pop Bus): clean curbside stop / stand note with no fake platform or door controls',
    ],
  },
  {
    patch: 'PATCH 13A',
    version: 'v0.13.0',
    titleTh: 'เว้นชื่อสถานีใหม่ให้ว่างพร้อมพิมพ์ทันที',
    titleEn: 'Leave new station names blank by default',
    notesTh: [
      'เวลาวางสถานีใหม่ (ทั้งสถานีอิสระและสถานีบนสาย) ช่องชื่อไทยและอังกฤษจะเว้นว่างไว้ ไม่เติม “สถานี N / Station N” เพื่อให้พิมพ์ชื่อจริงได้ทันทีโดยไม่ต้องลบก่อน',
      'เพิ่ม placeholder แนะนำในช่องชื่อสถานี และให้ป้ายบนแผนที่แสดงเฉพาะรหัสสถานีสะอาดๆ หากยังไม่ได้กรอกชื่อ',
    ],
    notesEn: [
      'New standalone and on-line stations now start with blank Thai/English names so you can type immediately without clearing default text',
      'Added clean input placeholders and kept map labels showing just the station code until a name is entered',
    ],
  },
  {
    patch: 'PATCH 12C',
    version: 'v0.12.2',
    titleTh: 'แปลชื่อประเภทย่อย / ระบบที่เป็นภาษาไทยเป็นอังกฤษครบทั้งหมด',
    titleEn: 'Full English localization for Thai system/sub-type presets',
    notesTh: [
      'เพิ่มพจนานุกรมแปลภาษาอังกฤษสำหรับประเภทย่อย/ระบบภาษาไทยทั้งหมด เช่น ซอย (Soi (Alley)), ตลาด (Market), เชื่อมสถานี (Station Feeder), สี่ล้อแดง (Red Truck), รอบเมือง (City Loop), ขึ้นดอย (Hill Route), สายประจำทาง (Main Route), สายย่อย (Branch Route), สายในมหาลัย (Campus Loop), BMTA (ขสมก.)',
      'ซิงก์การแปลอัตโนมัติทั้งในปุ่มเลือกประเภทย่อย, หัวข้อหมวดหมู่ทางซ้าย, หน้ารายละเอียดสาย และหน้าต่างตารางการเดินรถ โดยไม่กระทบข้อมูลที่บันทึกไว้',
    ],
    notesEn: [
      'Added English translations for all built-in Thai system presets (Soi (Alley), Market, Station Feeder, Red Truck, City Loop, Hill Route, Main Route, Branch Route, Campus Loop, BMTA)',
      'Applied seamlessly across SystemPicker, LineSidebar category headers, RouteInspector badges, and TimetableModal without altering stored line keys',
    ],
  },
  {
    patch: 'PATCH 12B',
    version: 'v0.12.1',
    titleTh: 'จัดกลุ่มสายตามหมวดหมู่ “ประเภทย่อย / ระบบ” ทางซ้าย & ลากย้ายข้ามหมวดได้',
    titleEn: 'Group sidebar lines by system category with cross-category drag-and-drop',
    notesTh: [
      'นำค่าประเภทย่อย / ระบบ (เช่น BTS, MRT, ARL, BRT หรือที่เพิ่มเอง) มาแสดงเป็นหัวข้อหมวดหมู่ทางซ้ายแทนการติดป้ายซ้ำในแต่ละแถว',
      'พับ/กางแต่ละหมวดหมู่ได้ และลากสายข้ามไปวางในหมวดอื่นหรือบนหัวข้อหมวดเพื่อเปลี่ยนระบบได้ทันที',
    ],
    notesEn: [
      'Grouped sidebar lines under collapsible category headers based on their sub-type/system (removing the redundant inline tag pill)',
      'Drag lines onto another category header or line row to reorder and reassign their category automatically',
    ],
  },
  {
    patch: 'PATCH 12A',
    version: 'v0.12.0',
    titleTh: 'แก้ฟอร์มสร้างสายตกขอบ (Scroll + ปุ่มติดล่าง) & วางสถานีอิสระก่อนผูกสายได้',
    titleEn: 'Scrollable New Line form with sticky buttons & standalone unassigned stations',
    notesTh: [
      'แก้หน้า “สร้างสายใหม่” ให้เลื่อนข้อมูลด้านในได้เต็มพื้นที่ และตรึงปุ่ม “ยกเลิก / สร้างสาย” ไว้ด้านล่างเสมอ ไม่ตกขอบจออีกต่อไป',
      'รองรับการวาง “สถานีอิสระ” (ยังไม่ผูกสายใด) บนแผนที่ได้ทันทีโดยไม่ต้องเลือกสายก่อน (กดที่สายเดิมซ้ำเพื่อยกเลิกการเลือกสาย หรือวางตอนยังไม่เลือกสาย)',
      'สถานีอิสระแสดงหมุดสีเทาเส้นประบนแผนที่ และเมื่อคลิกเปิดการ์ดสถานีสามารถเลือกผูกเข้าสายที่ต้องการได้ทันที',
    ],
    notesEn: [
      'Made the New Line form scrollable with sticky Cancel/Create footer buttons so they never clip off-screen',
      'Added standalone unassigned stations: click the map with no active line selected to place a free station first, then assign it to any line(s) later',
      'Unassigned stations render with a dashed slate pin and show a quick assign-to-line picker inside StationCard',
    ],
  },
  {
    patch: 'PATCH 11A',
    version: 'v0.11.0',
    titleTh: 'ระบบเชื่อมสถานีครบทั้ง 3 รูปแบบ (Interchange Transfer Links)',
    titleEn: '3-type station interchange transfer linking with map connectors',
    notesTh: [
      'เพิ่มเครื่องมือ “เชื่อมสถานี” ในการ์ดสถานี รองรับครบทั้ง 3 รูปแบบ:',
      '  1) ใช้สถานีเดียวกัน ชื่อเดียวกัน (เชื่อมสายอื่นเข้าสถานีนี้โดยตรง)',
      '  2) คนละสถานี ชื่อคนละชื่อ (เช่น อโศก ↔ สุขุมวิท) พร้อมเส้นทางเดินเชื่อมประบนแผนที่',
      '  3) คนละสถานี ชื่อเดียวกัน (คัดลอกชื่อสถานีให้ตรงกันอัตโนมัติ + เส้นทางเดินเชื่อมประ)',
      'คำนวณระยะเดินเชื่อม (เมตร) และเวลาเดินโดยประมาณอัตโนมัติ พร้อมบันทึกและส่งออก JSON ได้ครบ',
    ],
    notesEn: [
      'Added a 3-type “Link Transfer” tool inside StationCard supporting:',
      '  1) Same station, same name (attach another line directly to this station)',
      '  2) Separate stations, different names (dashed walking-transfer connector on the map)',
      '  3) Separate stations, same name (syncs Thai/English names + dashed walking-transfer connector)',
      'Automatically displays walking distance (m), estimated walk time, and persists/exports links cleanly',
    ],
  },
  {
    patch: 'PATCH 10D',
    version: 'v0.10.3',
    titleTh: 'ลาก–วางจัดเรียงลำดับสายเองได้ (Drag & Drop Reorder)',
    titleEn: 'Drag-and-drop line reordering in LineSidebar',
    notesTh: [
      'เพิ่มมือจับลาก (⋮⋮) ให้แต่ละรายการสายในแถบซ้าย สามารถลากสลับขึ้น–ลงจัดลำดับเองได้ตามใจชอบ',
      'บันทึกลำดับที่จัดไว้ลงใน LocalStorage และซิงก์ลำดับเดียวกันไปยังตารางการเดินรถและหน้าอื่นอัตโนมัติ',
    ],
    notesEn: [
      'Added a drag handle (⋮⋮) to every line row in the sidebar so you can drag and reorder lines up/down freely',
      'Custom line order persists in LocalStorage and propagates automatically across Timetable and Overview selectors',
    ],
  },
  {
    patch: 'PATCH 10C',
    version: 'v0.10.2',
    titleTh: 'เข็มทิศรีเซ็ตทิศเหนือ (N) & ปุ่มสลับมุมมอง 2D / 3D แบบ Google Maps',
    titleEn: 'Google Maps-style Compass (North reset) & 2D / 3D tilt toggle',
    notesTh: [
      'เพิ่มปุ่มเข็มทิศ (N) มุมขวาล่างที่หมุนตามมุมแผนที่จริง กดครั้งเดียวเพื่อรีเซ็ตกลับทิศเหนือ (0°) แบบลื่นไหล',
      'เพิ่มปุ่มสลับมุมมอง 2D / 3D (ก้ม–เงยแผนที่ 0° ↔ 52°) พร้อมไฮไลท์สีเมื่ออยู่ในโหมด 3D',
    ],
    notesEn: [
      'Added a live-rotating North Compass button on the bottom-right corner; click to smoothly reset bearing to 0° (North up)',
      'Added a 2D / 3D tilt toggle button smoothly easing pitch between 0° and 52°',
    ],
  },
  {
    patch: 'PATCH 10B',
    version: 'v0.10.1',
    titleTh: 'แก้เส้นหายตอนเปลี่ยนธีม, ลบทางออก, สีปุ่มระดับทางตรงกราฟ & คำนวณเวลาเดินทาง',
    titleEn: 'Theme-switch line fix, remove exits, chart-matched grade colors & Trip Estimator',
    notesTh: [
      'แก้บั๊กเส้นของทุกประเภทการโดยสารหายเวลาเปลี่ยนธีม/แผนที่ฐาน โดยใช้ setStyle(..., { diff: false }) และระบบกู้คืน layer อัตโนมัติ',
      'ลบส่วนทางออกสถานีออกเพื่อให้การ์ดสถานีกะทัดรัดและโฟกัสกับข้อมูลที่ใช้งานจริง',
      'ปรับสีปุ่ม ยกระดับ (น้ำเงิน), พื้นดิน (เขียว), ใต้ดิน (เทา) ให้ตรงกับกราฟแท่งและป้ายสรุป',
      'เปลี่ยนหน้า “ภาพรวมทุกสาย” ฝั่งขวาที่ไม่ซ้ำกับรายการสายฝั่งซ้าย เป็นสรุปโครงข่ายรวม, จำนวนรถที่กำลังวิ่งจริงตอนนี้, กราฟระดับทางรวม และเครื่องมือ “คำนวณเวลาเดินทาง” (ต้นทาง → ปลายทาง)',
    ],
    notesEn: [
      'Fixed transit lines disappearing on theme/basemap switch for all 10 modes using setStyle({ diff: false }) and styledata recovery',
      'Removed Station Exits section to keep the Station Card clean and focused',
      'Matched Elevated (blue), At-grade (green), and Underground (slate) button colors to the grade bar chart',
      'Replaced the duplicate line list in RouteInspector overview with Network KPIs, live active vehicle count, mode breakdown, and an interactive Trip Time Estimator',
    ],
  },
  {
    patch: 'PATCH 10A',
    version: 'v0.10.0',
    titleTh: 'แผนผังสายแนวตั้ง ต้นทาง–ปลายทาง, ชานชาลาไป–กลับ & ซิงก์รถวิ่งกับเวลาจริง',
    titleEn: 'Vertical line schematic, outbound/return platforms & timetable-synced vehicles',
    notesTh: [
      'เปลี่ยนรายการปุ่มรหัสสถานี (E8, E9, N3...) ในหน้าต่างรายละเอียดสายเป็น “แผนผังสายรถไฟฟ้าแนวตั้ง” แสดงเรียงตามลำดับจริง พร้อมชื่อสถานี จุดเชื่อมต่อ และปุ่มสลับทิศทาง ขาไป / ขากลับ',
      'แยกชานชาลาและฝั่งประตูเปิดในการ์ดสถานีเป็นทั้ง “ขาไป (→ ปลายทาง)” และ “ขากลับ (→ ต้นทาง)” เพื่อป้องกันความสับสน',
      'ซิงก์การวิ่งของขบวนรถ/เรือบนแผนที่ให้ตรงกับเวลาเปิด–ปิดให้บริการจริง (เช่น ตี 2 รถไฟฟ้า/รถไฟจะหยุดวิ่งและหายจากแผนที่อัตโนมัติ)',
      'ตรวจสอบและปรับตัวนับสถานีในหน้ารายละเอียดสายให้ตัดรหัสซ้ำทั้งหมด',
    ],
    notesEn: [
      'Replaced horizontal station-code pills with a vertical transit-line schematic showing full station names, interchange rings, termini, and a direction toggle',
      'Split Station Card platforms and door-side selectors into separate Outbound and Return directions with explicit destination names',
      'Synced live animated vehicles on the map with real timetable operating hours so vehicles stop running during closed hours (e.g. 02:00 AM)',
      'Deduplicated station and hub counters in RouteInspector analytics',
    ],
  },
  {
    patch: 'PATCH 9B',
    version: 'v0.9.1',
    titleTh: 'ล็อคการต่อสถานีเข้ากับปลาย/ช่วงที่ใกล้ที่สุด & แก้บั๊กหมุดทับซ้อน',
    titleEn: 'Smart nearest-station/segment lock & waypoint index hardening',
    notesTh: [
      'เวลาวางสถานีใหม่ ระบบจะคำนวณจุดที่ใกล้ที่สุดบนสายที่กำลังวาด (ต่อปลายต้นทาง / แทรกกลางช่วงพร้อมคงหมุดดัดโค้ง / ต่อปลายทาง) ไม่กระโดดไปเชื่อมสถานีไกลๆ',
      'ล็อคสายและสีตามสายที่เลือกอยู่ (Active Line) เสมอ แม้จะวางใกล้สถานีจุดเชื่อมต่อที่มี 2–3 สายก็ไม่เดาสีผิด',
      'ป้องกันการคลิกเบิ้ลวางสถานีซ้ำที่ตำแหน่งเดิม (< 15 ม.) และให้ตัวนับสถานีรายสายนับเฉพาะสถานีไม่ซ้ำ',
      'แก้การปักหมุดบนเส้นที่ทับกันให้เลือกสายที่กำลังวาดก่อน และแก้ index หมุดให้ใช้อ้างอิงสดตลอดเวลาเวลาลากหรือคลิกขวาลบ',
    ],
    notesEn: [
      'New stations now attach to the nearest terminus or split the closest segment of the active line while preserving curve waypoints',
      'Strictly locked station ownership and color to the active line even near multi-line interchange hubs',
      'Guarded against accidental duplicate clicks within 15m and deduplicated per-line station counts',
      'Prioritized the active line when placing waypoints on overlapping routes and fixed live waypoint dataset indices',
    ],
  },
  {
    patch: 'PATCH 9A',
    version: 'v0.9.0',
    titleTh: 'ตั้งค่าระดับทางแบบเลือกช่วง (Range) & เพิ่มขอบว่างหน้าต่างตารางเดินรถ',
    titleEn: 'Station-range track grade editor & improved TimetableModal padding',
    notesTh: [
      'เปลี่ยนการตั้งค่า ยกระดับ / พื้นดิน / ใต้ดิน ในหน้าต่างรายละเอียดสายเป็นแบบเลือกช่วงสถานี (จาก → ถึง) หรือทั้งสาย พร้อมสรุปช่วงระดับทางต่อเนื่องให้อ่านง่ายไม่รก',
      'เพิ่มปุ่มเปิด/ปิดดูรายช่วงแบบย่อได้เผื่อต้องการเช็กระยะทางหรือจำนวนหมุดแต่ละช่วง',
      'เพิ่มระยะห่างขอบซ้าย–ขวา–ล่าง (padding) ให้หน้าต่างตารางการเดินรถดูโปร่งและอ่านสบายตาขึ้น',
    ],
    notesEn: [
      'Replaced the bulky per-segment grade list with a compact station-range selector (From → To / Entire line) plus merged consecutive grade range summaries',
      'Kept individual segment details in a collapsible toggle when needed',
      'Added comfortable inner padding around the Operating Timetable modal',
    ],
  },
  {
    patch: 'PATCH 8A',
    version: 'v0.8.0',
    titleTh: 'แก้บั๊กจำนวนสถานีเกิน (+2) & ซ่อนหมุดอัตโนมัติเมื่อออกจากโหมดหมุด',
    titleEn: 'Fixed phantom station count bug & auto-hide waypoints when leaving waypoint mode',
    notesTh: [
      'เพิ่มระบบล้างสถานีตกค้าง (Orphan Station Cleanup) อัตโนมัติตอนโหลดข้อมูลและตอนสร้าง/นำเข้าสถานี ทำให้ยอดสถานีใน Legend, หน้าตั้งค่า และเลขสถานีใหม่ตรงกับที่วางจริงบนแผนที่เสมอ',
      'เปลี่ยนค่าเริ่มต้นของหมุดเป็นซ่อน และซ่อนหมุดอัตโนมัติทันทีเมื่อสลับออกจากเครื่องมือ “หมุด” ไปเป็น “เลือก” หรือ “วาดสาย”',
    ],
    notesEn: [
      'Added automatic orphan-station pruning on hydration, station creation, and import so station counts always match visible stations on the map',
      'Auto-hides curve waypoints immediately when switching away from the Waypoint tool (and defaults waypoints to hidden)',
    ],
  },
  {
    patch: 'PATCH 7A',
    version: 'v0.7.0',
    titleTh: 'ตารางการเดินรถสมจริงครบทั้ง 10 ประเภท & ตัดฟีเจอร์ส่วนเกินออก',
    titleEn: 'Realistic Thai timetables for all 10 modes & removed facilities / wayfinding',
    notesTh: [
      'เพิ่มตารางการเดินรถสมจริง (Timetable) ครบทั้ง 10 ประเภท พร้อมโปรไฟล์เฉพาะระบบ BTS, MRT, ARL, SRT สายสีแดง, BRT, เรือด่วนเจ้าพระยา, เรือคลองแสนแสบ และเรือข้ามฟาก',
      'รองรับการสลับวันธรรมดา / วันหยุด, ทิศทางไป–กลับ, สถานีอ้างอิง (คำนวณเวลาเดินทางจากต้นทางอัตโนมัติ) และไฮไลท์เที่ยวรถถัดไปตามเวลาจำลอง 24 ชม.',
      'แสดงสถานะเปิด/ปิดให้บริการและความถี่ชั่วโมงเร่งด่วน (Peak / Off-Peak / Late) บนการ์ดสถานี',
      'ลบส่วน “สิ่งอำนวยความสะดวก” และ “ออกแบบป้ายบอกทาง (Wayfinding)” ออกเพื่อให้หน้าเว็บกระชับและโฟกัสการออกแบบโครงข่ายมากขึ้น',
    ],
    notesEn: [
      'Added realistic hour-by-hour operating timetables for all 10 transit modes plus system overrides (BTS, MRT, ARL, SRT Red Line, BRT, Chao Phraya Express, Saen Saeb, Cross-River)',
      'Supports weekday/weekend toggle, direction reversal, per-station travel-time offset, and live next-trip highlighting from the 24h sim clock',
      'Updated Station Card departures to respect operating hours and peak/off-peak headways',
      'Removed Facilities and Wayfinding Sign Designer to keep the workspace focused and uncluttered',
    ],
  },
  {
    patch: 'PATCH 6N',
    version: 'v0.6.14',
    titleTh: 'ป้ายสถานีบนแผนที่ใช้ฟอนต์ Google Sans จริงแล้ว',
    titleEn: 'Applied Google Sans to MapLibre station labels',
    notesTh: [
      'override ฟอนต์เริ่มต้น Helvetica Neue ของ MapLibre (.maplibregl-map) ให้ป้ายสถานีทั้งหมดแสดงเป็น Google Sans + Noto Sans Thai คมชัดเหมือนส่วน UI อื่น',
    ],
    notesEn: [
      'Overrode MapLibre’s default Helvetica Neue font so all map station labels render in Google Sans + Noto Sans Thai',
    ],
  },
  {
    patch: 'PATCH 6M',
    version: 'v0.6.13',
    titleTh: 'แก้ปุ่มสถานี/หมุดดีดตามช้า & ปรับรูปทรงรถหันหัวตามเส้นทาง',
    titleEn: 'Fixed marker pan lag & added directional bearing-rotated vehicles',
    notesTh: [
      'ถอด CSS transform transition ที่ชนกับ MapLibre ออกจากปุ่มสถานีและหมุด ทำให้ปุ่มเกาะติดเส้นทันทีเวลาเลื่อน/ซูม',
      'เปลี่ยนตัวรถไฟฟ้า/รถไฟ/เรือ/รถเมล์/รถแดง เป็นทรงเรียวยาวพร้อมไฟหน้าและหัวเรือแหลม',
      'หมุนหัวรถตามทิศทางโค้งเส้นทาง (bearing) แบบเรียลไทม์ทั้งขาไปและขากลับ',
    ],
    notesEn: [
      'Removed conflicting CSS transform/transition from station & waypoint markers for instant lock during pan/zoom',
      'Upgraded vehicle silhouettes (elongated railcars, pointed ferry hull with flag, buses & local feeders)',
      'Rotated every vehicle dynamically along the track bearing on both outbound and return trips',
    ],
  },
  {
    patch: 'PATCH 6L',
    version: 'v0.6.12',
    titleTh: 'ลบขีดสีด้านบน, ปรับขนาดหน้าเว็บ (UI Scale) & ธีมมืด Legacy Black',
    titleEn: 'Removed top accent stripe, proportional UI Scale & Legacy Black dark theme',
    notesTh: [
      'เอาเส้นสีด้านบนสุดของหน้าเว็บออกเพื่อไม่ให้ดูเหมือนแถบกำลังโหลด',
      'เพิ่มตัวปรับขนาดหน้าเว็บในหน้า Settings (85% – 115%) โดยสัดส่วนฟอนต์คงที่ ไม่เคลื่อน และไม่ตัดเป็น ...',
      'ปรับสีหลักของธีมมืดเป็นสีดำแท้ (#000000 / Legacy Black) ทุกพรีเซ็ต',
    ],
    notesEn: [
      'Removed the top accent stripe on the navigation bar',
      'Added proportional UI Scale setting (85%–115%) keeping MapLibre canvas 1:1 and text unbroken',
      'Switched dark mode primary color to true Legacy Black (#000000)',
    ],
  },
  {
    patch: 'PATCH 6K',
    version: 'v0.6.11',
    titleTh: 'จัดวาง TopBar ให้สมดุลกระชับ & เปลี่ยน Waypoint เป็น “หมุด”',
    titleEn: 'Balanced compact TopBar & localized Thai “หมุด” terminology',
    notesTh: [
      'ย่อขนาดแถบและปุ่มเครื่องมือด้านบน (เลือก / วาดสาย / หมุด) ให้กะทัดรัด สมดุล ไม่อึดอัด',
      'ย้ายแถบปรับความเร็วเข้าไปไว้ในป๊อปอัปนาฬิกา 24 ชม. และเอาปุ่มปิดเสียงที่ซ้ำซ้อนออกจาก TopBar',
      'เปลี่ยนคำว่า Waypoint ในเมนูภาษาไทยทั้งหมดเป็นคำว่า “หมุด” ที่เข้าใจง่ายเป็นธรรมชาติ',
    ],
    notesEn: [
      'Streamlined TopBar height, spacing, and tool pill sizing',
      'Moved simulation speed slider inside the 24h clock popover and removed duplicate mute toggle from TopBar',
      'Replaced Thai “Waypoint” strings with natural Thai “หมุด”',
    ],
  },
  {
    patch: 'PATCH 6J',
    version: 'v0.6.10',
    titleTh: 'Metroprologue, ไอคอน Apple App, ประเภทย่อยเพิ่มเอง & ธีม 2 สี',
    titleEn: 'Metroprologue branding, Apple Web App icons, custom sub-types & 2-color themes',
    notesTh: [
      'เปลี่ยนชื่อเป็น Metroprologue พร้อม apple-touch-icon.png และ manifest.webmanifest รองรับ Add to Home Screen',
      'เพิ่ม/บันทึกประเภทย่อยหรือระบบเองได้ไม่จำกัด และกด × ลบรายการที่เพิ่มเองได้',
      'เพิ่ม Dropdown เลือกธีม 2 สี (สีหลัก + สีปุ่ม) 5 พรีเซ็ต + กำหนดเอง พร้อมบันทึกใน LocalStorage',
    ],
    notesEn: [
      'Capitalized brand to Metroprologue with 180px Apple Touch Icon & PWA manifest',
      'Added saveable custom sub-types/systems per mode with instant remove',
      'Added Antigravity-style Appearance dropdown with 5 two-color presets + Custom',
    ],
  },
  {
    patch: 'PATCH 6I',
    version: 'v0.6.9',
    titleTh: 'ระบบเสียง, เจาะลึกสาย/สถานี, หน้าอัปเดต & จัด TopBar ใหม่',
    titleEn: 'Sound effects, deep line/station details, changelog & cleaner TopBar',
    notesTh: [
      'เพิ่มเสียง interact ด้วย Web Audio API (คลิก, วางสถานี, เชื่อม Hub, ปล่อยรถ, ลบ) พร้อมปุ่มปิด/เปิดเสียง',
      'เพิ่มหน้าสรุปเจาะลึกสาย (ระยะทาง, เวลาวิ่งเฉลี่ย, Headway, สัดส่วนยกระดับ/ใต้ดิน, รายชื่อสถานีคลิกได้)',
      'เปลี่ยนปุ่มดาวเทียมเป็น Dropdown แผนที่ฐาน (สว่าง / มืด / ดาวเทียม) และตัดปุ่มซ้ำซ้อนออก',
      'เพิ่มหน้าข้อมูล Update Patch ให้เช็กเวอร์ชันและรายการเปลี่ยนแปลงย้อนหลังได้',
    ],
    notesEn: [
      'Added Web Audio API sound effects (click, station place, interchange, dispatch, delete) with mute toggle',
      'Added deep line analytics (travel time, headway, grade breakdown bar, clickable station list)',
      'Replaced standalone Satellite & duplicate theme buttons with one clean Base Map dropdown',
      'Added Update Patch changelog modal with full release history',
    ],
  },
  {
    patch: 'PATCH 6H',
    version: 'v0.6.8',
    titleTh: 'เวลาจำลอง 24 ชม., ขยายขบวน 30/สาย & Wayfinding Designer',
    titleEn: '24h sim clock, 30/line (120 total) vehicle cap & Wayfinding Designer',
    notesTh: [
      'ขยายจำนวนรถสูงสุด 30 ขบวน/สาย (120 รวมทั้งแผนที่) พร้อมตัวนับรวมสด ๆ',
      'เพิ่มเวลาจำลอง 00:00–24:00 และตารางเที่ยวรถถัดไปใน StationCard',
      'เพิ่มตัวแก้ไขชานชาลา & ฝั่งประตูเปิด (ซ้าย/ขวา/ทั้งสองฝั่ง)',
      'เพิ่มเครื่องมือออกแบบป้ายบอกทาง (BTS, MRT, SRT Aphiwat, LED Matrix) ส่งออก PNG ได้',
    ],
    notesEn: [
      'Raised vehicle limit to 30 per line (120 global cap) with live counter',
      'Added 00:00–24:00 sim clock and estimated next departures inside StationCard',
      'Added platform number & door side editor per line',
      'Added Wayfinding Sign Designer modal with 4 themes and PNG export',
    ],
  },
  {
    patch: 'PATCH 6G',
    version: 'v0.6.7',
    titleTh: 'ปรับระยะลูกศร Dropdown ทุกกล่อง',
    titleEn: 'Uniform padded custom chevrons on all dropdowns',
    notesTh: [
      'เปลี่ยนลูกศร select ทุกกล่องให้รองรับ Light/Dark และเว้นระยะจากขอบขวาสบายตา',
    ],
    notesEn: ['Standardized padded SVG chevrons across every select input'],
  },
  {
    patch: 'PATCH 6F',
    version: 'v0.6.6',
    titleTh: 'รองรับตัวคั่น | เพื่อขึ้นบรรทัดใหม่',
    titleEn: 'Manual pipe (|) line breaks across labels & UI',
    notesTh: ['พิมพ์เครื่องหมาย | ในชื่อสถานี, ชื่อสาย หรือทางออก เพื่อตัดบรรทัดได้เอง'],
    notesEn: ['Type | anywhere in station names, line names, or exits for manual breaks'],
  },
  {
    patch: 'PATCH 6E',
    version: 'v0.6.5',
    titleTh: 'ประเภทย่อย (BTS/MRT/ARL/BRT) & แก้ไขได้เกือบทุกอย่าง',
    titleEn: 'System sub-types (BTS/MRT/ARL/BRT) & full line editor',
    notesTh: [
      'เพิ่มแท็กระบบ/ประเภทย่อยแยกในแต่ละหมวด พร้อมพรีเซ็ตและพิมพ์เองได้',
      'ถอดการตัดข้อความด้วย ... ออก ให้แสดงชื่อเต็มแบบเป็นธรรมชาติ',
    ],
    notesEn: [
      'Added system/sub-type presets & custom tags inside each transit mode',
      'Removed awkward ellipsis truncation so full Thai/English names wrap cleanly',
    ],
  },
  {
    patch: 'PATCH 6D',
    version: 'v0.6.4',
    titleTh: 'โหมดแผนที่เต็มจอ (Fullscreen) พร้อมแถบเครื่องมือลอย',
    titleEn: 'Fullscreen map mode with floating editing toolbar',
    notesTh: ['เข้าโหมดเต็มจอได้โดยยังสร้าง แก้ไข และลบสาย/สถานีได้ครบ'],
    notesEn: ['Full-viewport map with floating tools and overlay drawers'],
  },
  {
    patch: 'PATCH 6C',
    version: 'v0.6.3',
    titleTh: 'เพิ่มโหมดท้องถิ่นไทย (รถสองแถว, รถแดง, รถกระป๋อง, รถป๊อป)',
    titleEn: 'Thai local modes: Songthaew, Red Truck, Subaru, Pop Bus',
    notesTh: ['ขยายเป็น 10 โหมดขนส่งพร้อมไอคอนและรูปทรงรถวิ่งแยกชัดเจน'],
    notesEn: ['Expanded to 10 transit modes with shared ModeIcon component'],
  },
  {
    patch: 'PATCH 6B',
    version: 'v0.6.2',
    titleTh: 'มุมมองแผนที่ดาวเทียม (Esri Satellite)',
    titleEn: 'Esri Satellite imagery view & balanced labels',
    notesTh: ['เพิ่มแผนที่ดาวเทียมฟรี ยก Legend พ้นปุ่ม i และจัดบรรทัดป้ายชื่อสมดุล'],
    notesEn: ['Added Esri World Imagery, lifted legend above attribution, balanced label wrap'],
  },
  {
    patch: 'PATCH 6A',
    version: 'v0.6.1',
    titleTh: 'Undo/Redo (Ctrl+Z) & แยก Bundle ด้วย manualChunks',
    titleEn: 'Undo/Redo history & Vite code-splitting',
    notesTh: ['ย้อนกลับได้สูงสุด 40 สเตป และลดขนาดไฟล์แอปหลักเหลือ ~92 kB'],
    notesEn: ['Added 40-step Undo/Redo history and split maplibre/react chunks'],
  },
  {
    patch: 'PATCH 5B',
    version: 'v0.5.2',
    titleTh: 'โลโก้รถไฟฟ้า+ปักหมุด, AnimatedNumber & หน้าตั้งค่าผู้ใช้',
    titleEn: 'Transparent logo, animated counters & User/Settings modal',
    notesTh: ['เพิ่มโลโก้ SVG โปร่งใส ตัวเลขไหลลื่น และเลือกหน่วย km/mi หรือ km/h/mph'],
    notesEn: ['Added transparent SVG brand logo, easing stats, and unit settings'],
  },
  {
    patch: 'PATCH 5A',
    version: 'v0.5.1',
    titleTh: 'Legend, ป้ายชื่อ 2 ภาษาอัจฉริยะ, สิ่งอำนวยความสะดวก & Multi-select',
    titleEn: 'Legend, smart bilingual LOD labels, facilities & multi-select',
    notesTh: ['เพิ่ม Shift+คลิก เลือกหลายสถานี และถามยืนยันก่อนลบสาย/สถานี'],
    notesEn: ['Added Shift+Click multi-select, facility chips, and delete confirmations'],
  },
  {
    patch: 'PATCH 4A',
    version: 'v0.4.0',
    titleTh: 'Export PNG, Export/Import JSON & ปุ่มลัดจังหวัด',
    titleEn: 'PNG export, JSON schema v1 & Thai city quick-jump',
    notesTh: ['ส่งออกภาพแผนที่คมชัดโดยซ่อน Waypoint อัตโนมัติ'],
    notesEn: ['Direct Canvas PNG export without waypoints and v1 JSON save/load'],
  },
  {
    patch: 'PATCH 3A',
    version: 'v0.3.0',
    titleTh: 'รถ/เรือวิ่งจริง, ฟิลเตอร์แยกโหมด & เส้นโค้ง Smooth',
    titleEn: 'Live vehicles, mode filters & smooth Catmull-Rom curves',
    notesTh: ['รถวิ่งไปกลับตามเส้นทางและ Waypoint ปรับ Play/Pause และความเร็วได้'],
    notesEn: ['Animated ping-pong vehicles along waypoints with ferry flags'],
  },
  {
    patch: 'PATCH 2A',
    version: 'v0.2.0',
    titleTh: 'ระดับทาง, RouteInspector, StationCard & ทางออก',
    titleEn: 'Track grades, RouteInspector, StationCard & custom exits',
    notesTh: ['แยกระดับยกระดับ/พื้นดิน/ใต้ดิน และป้าย Auto-Interchange'],
    notesEn: ['Elevated/at-grade/underground styling, hub badges, and exit editor'],
  },
  {
    patch: 'PATCH 1A',
    version: 'v0.1.0',
    titleTh: 'แผนที่เปล่ากรุงเทพฯ, วาดสาย & Waypoint',
    titleEn: 'Empty Bangkok MapLibre canvas, line drawing & waypoints',
    notesTh: ['โครงโปรเจกต์เริ่มต้น พร้อมบันทึกอัตโนมัติลง LocalStorage'],
    notesEn: ['Initial Vite + React + MapLibre GL JS transit sandbox'],
  },
];
