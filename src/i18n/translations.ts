import type {
  Language,
  TransitMode,
  TrackGrade,
  LineStyle,
} from '../types/transit';

export const TRANSLATIONS: Record<
  Language,
  {
    appName: string;
    tagline: string;
    tools: {
      select: string;
      draw: string;
      waypoint: string;
      showWaypoints: string;
      hideWaypoints: string;
      lightMode: string;
      darkMode: string;
      satelliteMode: string;
      mapStyleLabel: string;
      inspector: string;
      play: string;
      pause: string;
      speed: string;
      exportPng: string;
      exportJson: string;
      importJson: string;
      jumpCity: string;
      importError: string;
      settings: string;
      undo: string;
      redo: string;
      fileMenu: string;
      enterFullscreen: string;
      exitFullscreen: string;
      toggleLinesDrawer: string;
    };
    settings: {
      title: string;
      profileTitle: string;
      displayName: string;
      displayRole: string;
      unitsTitle: string;
      distanceUnit: string;
      speedUnit: string;
      kmLabel: string;
      miLabel: string;
      kmhLabel: string;
      mphLabel: string;
      appearanceTitle: string;
      statsTitle: string;
      localNotice: string;
      close: string;
    };
    modes: Record<TransitMode, string>;
    grades: Record<TrackGrade, string>;
    lineStyles: Record<LineStyle, string>;
    sidebar: {
      linesTitle: string;
      filterTitle: string;
      newLine: string;
      createLine: string;
      cancel: string;
      lineNameTh: string;
      lineNameEn: string;
      lineCode: string;
      modeLabel: string;
      systemLabel: string;
      systemPlaceholder: string;
      colorLabel: string;
      flagColorLabel: string;
      stationsCount: string;
      noLinesYet: string;
      activeBadge: string;
      deleteLine: string;
      confirmDeleteLine: string;
      confirmClearAll: string;
      clearAll: string;
    };
    inspector: {
      title: string;
      empty: string;
      distanceUnit: string;
      segmentsTitle: string;
      noSegments: string;
      defaultGrade: string;
      editLineTitle: string;
      editColor: string;
      ferryFlag: string;
      interchangeCount: string;
      totalDistance: string;
      waypointsCount: string;
      backToList: string;
      vehiclesLabel: string;
      lineStyleLabel: string;
    };
    legend: {
      title: string;
      toggle: string;
      lines: string;
      stations: string;
      hubs: string;
      coverage: string;
      ferryFlag: string;
      interchange: string;
      modes: string;
    };
    multiSelect: {
      selected: string;
      deleteSelected: string;
      confirmDeleteMany: string;
      clear: string;
    };
    stationCard: {
      title: string;
      code: string;
      nameTh: string;
      nameEn: string;
      passingLines: string;
      interchangeBadge: string;
      exitsTitle: string;
      exitLabelPlaceholder: string;
      exitDescPlaceholder: string;
      addExit: string;
      quickAdd1234: string;
      noExits: string;
      deleteStation: string;
      confirmDeleteStation: string;
      close: string;
      platformsTitle: string;
      platformLabel: string;
      doorSideLabel: string;
      doorLeft: string;
      doorRight: string;
      doorBoth: string;
      nextDepartures: string;
      openTimetable: string;
    };
    clock: {
      title: string;
      resetMorning: string;
    };
    timetable: {
      title: string;
      close: string;
      noLines: string;
      noServiceDay: string;
      lineLabel: string;
      stationLabel: string;
      weekday: string;
      weekend: string;
      firstTrip: string;
      lastTrip: string;
      peakHeadway: string;
      offPeakHeadway: string;
      totalTrips: string;
      currentHeadway: string;
      minUnit: string;
      fromTerminus: string;
      periodPeak: string;
      periodOffPeak: string;
      periodLate: string;
      periodClosed: string;
      nextHighlight: string;
    };
    emptyState: {
      title: string;
      subtitle: string;
      step1: string;
      step2: string;
      step3: string;
    };
    hints: {
      select: string;
      drawNoLine: string;
      drawReady: string;
      waypoint: string;
    };
    stationPrefix: string;
    defaultLineName: string;
  }
> = {
  th: {
    appName: 'Metroprologue',
    tagline: 'แซนด์บ็อกซ์ออกแบบโครงข่ายขนส่ง',
    tools: {
      select: 'เลือก',
      draw: 'วาดสาย',
      waypoint: 'หมุด',
      showWaypoints: 'แสดงหมุด',
      hideWaypoints: 'ซ่อนหมุด',
      lightMode: 'โหมดสว่าง',
      darkMode: 'โหมดมืด',
      satelliteMode: 'ดาวเทียม',
      mapStyleLabel: 'แผนที่ฐาน',
      inspector: 'รายละเอียดสาย',
      play: 'เล่นรถวิ่ง',
      pause: 'หยุดชั่วคราว',
      speed: 'ความเร็ว',
      exportPng: 'บันทึก PNG',
      exportJson: 'ส่งออก JSON',
      importJson: 'นำเข้า JSON',
      jumpCity: 'ไปที่เมือง',
      importError: 'ไฟล์ JSON ไม่ถูกต้อง หรือไม่ตรงรูปแบบ Metroprologue (schemaVersion: 1)',
      settings: 'ผู้ใช้ & ตั้งค่า',
      undo: 'ย้อนกลับ (Ctrl+Z)',
      redo: 'ทำซ้ำ (Ctrl+Shift+Z)',
      fileMenu: 'ไฟล์ / ส่งออก',
      enterFullscreen: 'แผนที่เต็มจอ',
      exitFullscreen: 'ออกจากเต็มจอ',
      toggleLinesDrawer: 'สายทั้งหมด / สร้างสาย',
    },
    settings: {
      title: 'โปรไฟล์ผู้ใช้ & การตั้งค่า',
      profileTitle: 'ข้อมูลนักออกแบบ (Local)',
      displayName: 'ชื่อที่แสดง',
      displayRole: 'เมือง / ฉายาโปรเจกต์',
      unitsTitle: 'หน่วยการวัด',
      distanceUnit: 'หน่วยระยะทาง',
      speedUnit: 'หน่วยความเร็ว',
      kmLabel: 'กิโลเมตร (กม.)',
      miLabel: 'ไมล์ (mi)',
      kmhLabel: 'กม./ชม. (km/h)',
      mphLabel: 'ไมล์/ชม. (mph)',
      appearanceTitle: 'ภาษา & ธีม',
      statsTitle: 'สรุปโครงข่ายของคุณ',
      localNotice: 'ข้อมูลทั้งหมดถูกเก็บไว้ในเบราว์เซอร์ของคุณเท่านั้น (LocalStorage)',
      close: 'ปิด',
    },
    modes: {
      train: 'รถไฟ',
      metro: 'รถไฟฟ้า',
      tram: 'รถราง',
      bus: 'รถเมล์',
      ferry: 'เรือ',
      van: 'รถตู้',
      songthaew: 'รถสองแถว',
      redtruck: 'รถแดง',
      subaru: 'รถกระป๋อง',
      popbus: 'รถป๊อป',
    },
    grades: {
      elevated: 'ยกระดับ',
      'at-grade': 'พื้นดิน',
      underground: 'ใต้ดิน',
    },
    lineStyles: {
      polyline: 'เส้นตรงตามหมุด',
      smooth: 'โค้งลื่น (Smooth)',
    },
    sidebar: {
      linesTitle: 'เส้นทาง',
      filterTitle: 'กรองประเภท',
      newLine: 'สร้างสายใหม่',
      createLine: 'สร้างสาย',
      cancel: 'ยกเลิก',
      lineNameTh: 'ชื่อสาย (ไทย)',
      lineNameEn: 'ชื่อสาย (อังกฤษ)',
      lineCode: 'รหัสสาย (เช่น BTS, BL)',
      modeLabel: 'ประเภทหลัก',
      systemLabel: 'ประเภทย่อย / ระบบ',
      systemPlaceholder: 'เช่น BTS, MRT, ARL, BRT หรือพิมพ์เอง',
      colorLabel: 'สีเส้นทาง',
      flagColorLabel: 'สีธงเรือ',
      stationsCount: 'สถานี',
      noLinesYet: 'ยังไม่มีเส้นทางบนแผนที่',
      activeBadge: 'กำลังวาด',
      deleteLine: 'ลบสายนี้',
      confirmDeleteLine: 'ยืนยันการลบสายนี้และสถานีที่ไม่มีสายอื่นเชื่อมอยู่หรือไม่?',
      confirmClearAll: 'ต้องการล้างสถานีและเส้นทางทั้งหมดใช่ไหม?',
      clearAll: 'ล้างทั้งหมด',
    },
    inspector: {
      title: 'รายละเอียดเส้นทาง',
      empty: 'ยังไม่มีเส้นทางที่สร้าง เมื่อเริ่มสร้างสาย รายละเอียดและระยะทางจะแสดงที่นี่',
      distanceUnit: 'กม.',
      segmentsTitle: 'ช่วงเส้นทาง & ระดับทาง',
      noSegments: 'วางอย่างน้อย 2 สถานีเพื่อตั้งค่าระดับทาง',
      defaultGrade: 'ระดับเริ่มต้นตอนวาด',
      editLineTitle: 'แก้ไขข้อมูลสาย',
      editColor: 'สีสาย',
      ferryFlag: 'สีธงเรือ',
      interchangeCount: 'จุดเชื่อมต่อ',
      totalDistance: 'ระยะทางรวม',
      waypointsCount: 'หมุด',
      backToList: 'ดูทุกสาย',
      vehiclesLabel: 'จำนวนขบวน/คัน',
      lineStyleLabel: 'สไตล์เส้น',
    },
    legend: {
      title: 'สัญลักษณ์ & สรุปโครงข่าย',
      toggle: 'Legend',
      lines: 'สาย',
      stations: 'สถานี',
      hubs: 'จุดเชื่อม',
      coverage: 'ระยะทางรวม',
      ferryFlag: 'ธงเรือ',
      interchange: 'สถานีเชื่อมต่อ',
      modes: 'ระดับทาง & สัญลักษณ์',
    },
    multiSelect: {
      selected: 'เลือกแล้ว',
      deleteSelected: 'ลบที่เลือก',
      confirmDeleteMany: 'ยืนยันการลบสถานีที่เลือกทั้งหมดหรือไม่?',
      clear: 'ยกเลิกเลือก',
    },
    stationCard: {
      title: 'รายละเอียดสถานี',
      code: 'รหัส / ตัวย่อ',
      nameTh: 'ชื่อสถานี (ไทย)',
      nameEn: 'ชื่อสถานี (อังกฤษ)',
      passingLines: 'สายที่ผ่าน',
      interchangeBadge: 'จุดเชื่อมต่อ (Interchange)',
      exitsTitle: 'ทางออกสถานี',
      exitLabelPlaceholder: 'เช่น 1, 2, A',
      exitDescPlaceholder: 'รายละเอียด (ไม่บังคับ)',
      addExit: 'เพิ่ม',
      quickAdd1234: 'เติม 1–4',
      noExits: 'ยังไม่ได้กำหนดทางออก',
      deleteStation: 'ลบสถานี',
      confirmDeleteStation: 'ยืนยันการลบสถานีนี้หรือไม่?',
      close: 'ปิด',
      platformsTitle: 'ชานชาลา & ฝั่งประตูเปิด',
      platformLabel: 'ชานชาลา',
      doorSideLabel: 'ประตูเปิด',
      doorLeft: 'ฝั่งซ้าย',
      doorRight: 'ฝั่งขวา',
      doorBoth: 'ทั้งสองฝั่ง',
      nextDepartures: 'เที่ยวรถถัดไป',
      openTimetable: 'ดูตารางการเดินรถ',
    },
    clock: {
      title: 'เวลาจำลอง (24 ชม.)',
      resetMorning: 'รีเซ็ต 08:00',
    },
    timetable: {
      title: 'ตารางการเดินรถ',
      close: 'ปิด',
      noLines: 'ยังไม่มีสายที่สร้าง กรุณาสร้างสายก่อนดูตารางการเดินรถ',
      noServiceDay: 'ไม่มีรอบวิ่งในวันดังกล่าว',
      lineLabel: 'สาย',
      stationLabel: 'สถานีต้นทาง/อ้างอิง',
      weekday: 'วันธรรมดา (จ–ศ)',
      weekend: 'วันหยุด (ส–อา)',
      firstTrip: 'เที่ยวแรก',
      lastTrip: 'เที่ยวสุดท้าย',
      peakHeadway: 'ความถี่เร่งด่วน',
      offPeakHeadway: 'นอกเร่งด่วน',
      totalTrips: 'จำนวนเที่ยว/วัน',
      currentHeadway: 'ความถี่ตอนนี้',
      minUnit: 'นาที',
      fromTerminus: 'จากต้นทาง',
      periodPeak: 'ชั่วโมงเร่งด่วน',
      periodOffPeak: 'เวลาปกติ',
      periodLate: 'ดึก',
      periodClosed: 'ปิดให้บริการ',
      nextHighlight: 'เที่ยวถัดไป',
    },
    emptyState: {
      title: 'แผนที่ว่างพร้อมให้คุณออกแบบ',
      subtitle: 'เริ่มต้นสร้างโครงข่ายรถไฟ รถไฟฟ้า รถราง รถเมล์ เรือ และรถตู้ได้จากศูนย์',
      step1: '1. กด “สร้างสายใหม่” ทางซ้าย เลือกประเภทและสี',
      step2: '2. ใช้เครื่องมือ “วาดสาย” คลิกบนแผนที่เพื่อวางสถานี',
      step3: '3. กด Shift + คลิก เพื่อเลือกหลายสถานี หรือคลิกสถานีเพื่อแก้รายละเอียด',
    },
    hints: {
      select: 'โหมดเลือก: คลิกสถานีเปิดการ์ด · Shift+คลิก เลือกหลายสถานี',
      drawNoLine: 'กรุณาสร้างหรือเลือกสายทางด้านซ้ายก่อนเริ่มวาด',
      drawReady: 'คลิกบนแผนที่เพื่อวางสถานี (จิ้มสถานีเดิมเพื่อเชื่อมจุดต่อสาย)',
      waypoint: 'คลิกบนเส้นเพื่อปักหมุดดัดโค้ง (คลิกขวาที่หมุดเพื่อลบทันที)',
    },
    stationPrefix: 'สถานี',
    defaultLineName: 'สายใหม่',
  },
  en: {
    appName: 'Metroprologue',
    tagline: 'Transit Network Sandbox',
    tools: {
      select: 'Select / Drag',
      draw: 'Draw Stations',
      waypoint: 'Add Waypoint',
      showWaypoints: 'Show Waypoints',
      hideWaypoints: 'Hide Waypoints',
      lightMode: 'Light Mode',
      darkMode: 'Dark Mode',
      satelliteMode: 'Satellite',
      mapStyleLabel: 'Base Map',
      inspector: 'Inspector',
      play: 'Play vehicles',
      pause: 'Pause vehicles',
      speed: 'Speed',
      exportPng: 'Export PNG',
      exportJson: 'Export JSON',
      importJson: 'Import JSON',
      jumpCity: 'Jump to city',
      importError: 'Invalid JSON file or unsupported metroprologue schema (expected schemaVersion: 1).',
      settings: 'User & Settings',
      undo: 'Undo (Ctrl+Z)',
      redo: 'Redo (Ctrl+Shift+Z)',
      fileMenu: 'File / Export',
      enterFullscreen: 'Fullscreen Map',
      exitFullscreen: 'Exit Fullscreen',
      toggleLinesDrawer: 'Lines / New Line',
    },
    settings: {
      title: 'User Profile & Settings',
      profileTitle: 'Planner Profile (Local)',
      displayName: 'Display Name',
      displayRole: 'City / Project Note',
      unitsTitle: 'Measurement Units',
      distanceUnit: 'Distance Unit',
      speedUnit: 'Speed Unit',
      kmLabel: 'Kilometers (km)',
      miLabel: 'Miles (mi)',
      kmhLabel: 'km/h',
      mphLabel: 'mph',
      appearanceTitle: 'Language & Theme',
      statsTitle: 'Your Network Summary',
      localNotice: 'All data is stored locally in your browser (LocalStorage).',
      close: 'Close',
    },
    modes: {
      train: 'Train',
      metro: 'Metro',
      tram: 'Tram',
      bus: 'Bus',
      ferry: 'Ferry',
      van: 'Van',
      songthaew: 'Songthaew',
      redtruck: 'Red Truck',
      subaru: 'Subaru',
      popbus: 'Pop Bus',
    },
    grades: {
      elevated: 'Elevated',
      'at-grade': 'At-grade',
      underground: 'Underground',
    },
    lineStyles: {
      polyline: 'Straight segments',
      smooth: 'Smooth curve',
    },
    sidebar: {
      linesTitle: 'Lines',
      filterTitle: 'Mode Filter',
      newLine: 'New Line',
      createLine: 'Create',
      cancel: 'Cancel',
      lineNameTh: 'Name (Thai)',
      lineNameEn: 'Name (English)',
      lineCode: 'Line Code (e.g. BTS, BL)',
      modeLabel: 'Mode',
      systemLabel: 'Sub-type / System',
      systemPlaceholder: 'e.g. BTS, MRT, ARL, BRT or custom',
      colorLabel: 'Line Color',
      flagColorLabel: 'Ferry Flag Color',
      stationsCount: 'stations',
      noLinesYet: 'No lines on the map yet',
      activeBadge: 'Active',
      deleteLine: 'Delete line',
      confirmDeleteLine: 'Delete this line and any stations no longer served by another line?',
      confirmClearAll: 'Clear all stations and lines from the map?',
      clearAll: 'Clear All',
    },
    inspector: {
      title: 'Route Inspector',
      empty: 'No routes yet. Once you create a line, route details and distances will appear here.',
      distanceUnit: 'km',
      segmentsTitle: 'Segments & Track Grade',
      noSegments: 'Add at least 2 stations to configure segment grades.',
      defaultGrade: 'Default drawing grade',
      editLineTitle: 'Edit Line Details',
      editColor: 'Color',
      ferryFlag: 'Flag Color',
      interchangeCount: 'Interchanges',
      totalDistance: 'Total Distance',
      waypointsCount: 'waypoints',
      backToList: 'All lines',
      vehiclesLabel: 'Vehicles',
      lineStyleLabel: 'Line Style',
    },
    legend: {
      title: 'Legend & Network Stats',
      toggle: 'Legend',
      lines: 'lines',
      stations: 'stations',
      hubs: 'hubs',
      coverage: 'Coverage',
      ferryFlag: 'Ferry Flag',
      interchange: 'Interchange Hub',
      modes: 'Track Grades & Symbols',
    },
    multiSelect: {
      selected: 'selected',
      deleteSelected: 'Delete selected',
      confirmDeleteMany: 'Delete all selected stations?',
      clear: 'Clear',
    },
    stationCard: {
      title: 'Station Details',
      code: 'Code / Abbr.',
      nameTh: 'Name (Thai)',
      nameEn: 'Name (English)',
      passingLines: 'Serving Lines',
      interchangeBadge: 'Interchange Hub',
      exitsTitle: 'Station Exits',
      exitLabelPlaceholder: 'e.g. 1, 2, A',
      exitDescPlaceholder: 'Landmark (optional)',
      addExit: 'Add',
      quickAdd1234: 'Quick 1–4',
      noExits: 'No exits configured yet',
      deleteStation: 'Delete station',
      confirmDeleteStation: 'Delete this station?',
      close: 'Close',
      platformsTitle: 'Platforms & Door Side',
      platformLabel: 'Platform',
      doorSideLabel: 'Doors',
      doorLeft: 'Left side',
      doorRight: 'Right side',
      doorBoth: 'Both sides',
      nextDepartures: 'Next departures',
      openTimetable: 'View Timetable',
    },
    clock: {
      title: 'Sim Clock (24h)',
      resetMorning: 'Reset 08:00',
    },
    timetable: {
      title: 'Operating Timetable',
      close: 'Close',
      noLines: 'No lines yet. Create a line first to view its timetable.',
      noServiceDay: 'No service scheduled on this day.',
      lineLabel: 'Line',
      stationLabel: 'Station',
      weekday: 'Weekday (Mon–Fri)',
      weekend: 'Weekend (Sat–Sun)',
      firstTrip: 'First Trip',
      lastTrip: 'Last Trip',
      peakHeadway: 'Peak Headway',
      offPeakHeadway: 'Off-Peak',
      totalTrips: 'Trips / Day',
      currentHeadway: 'Current Headway',
      minUnit: 'min',
      fromTerminus: 'from terminus',
      periodPeak: 'Peak',
      periodOffPeak: 'Off-peak',
      periodLate: 'Late',
      periodClosed: 'Closed',
      nextHighlight: 'Next trip',
    },
    emptyState: {
      title: 'Blank canvas ready to build',
      subtitle: 'Design your own train, metro, tram, bus, ferry, and van network from scratch.',
      step1: '1. Click “New Line” on the left and pick mode & color',
      step2: '2. Switch to “Draw Stations” and click on the map',
      step3: '3. Shift+Click to multi-select stations, or click one for details',
    },
    hints: {
      select: 'Select mode: Click station for details · Shift+Click to multi-select',
      drawNoLine: 'Create or select a line on the left to start placing stations',
      drawReady: 'Click map to place a station (or click an existing station to interchange)',
      waypoint: 'Click a line segment to add a waypoint (right-click a pin to remove immediately)',
    },
    stationPrefix: 'Station',
    defaultLineName: 'New Line',
  },
};
