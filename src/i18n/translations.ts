import type { Language, TransitMode, TrackGrade } from '../types/transit';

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
    };
    modes: Record<TransitMode, string>;
    grades: Record<TrackGrade, string>;
    sidebar: {
      linesTitle: string;
      newLine: string;
      createLine: string;
      cancel: string;
      lineNameTh: string;
      lineNameEn: string;
      lineCode: string;
      modeLabel: string;
      colorLabel: string;
      flagColorLabel: string;
      stationsCount: string;
      noLinesYet: string;
      activeBadge: string;
      deleteLine: string;
      confirmClearAll: string;
      clearAll: string;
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
    appName: 'metroprologue',
    tagline: 'แซนด์บ็อกซ์ออกแบบโครงข่ายขนส่ง',
    tools: {
      select: 'เลือก / ลากสถานี',
      draw: 'วางสถานี & ลากสาย',
      waypoint: 'เพิ่ม Waypoint',
      showWaypoints: 'แสดง Waypoint',
      hideWaypoints: 'ซ่อน Waypoint',
      lightMode: 'โหมดสว่าง',
      darkMode: 'โหมดมืด',
    },
    modes: {
      train: 'รถไฟ',
      metro: 'รถไฟฟ้า',
      tram: 'รถราง',
      bus: 'รถเมล์',
      ferry: 'เรือ',
      van: 'รถตู้',
    },
    grades: {
      elevated: 'ยกระดับ',
      'at-grade': 'พื้นดิน',
      underground: 'ใต้ดิน',
    },
    sidebar: {
      linesTitle: 'เส้นทางทั้งหมด',
      newLine: 'สร้างสายใหม่',
      createLine: 'สร้างสาย',
      cancel: 'ยกเลิก',
      lineNameTh: 'ชื่อสาย (ไทย)',
      lineNameEn: 'ชื่อสาย (อังกฤษ)',
      lineCode: 'รหัสสาย (เช่น BTS, BL)',
      modeLabel: 'ประเภท',
      colorLabel: 'สีเส้นทาง',
      flagColorLabel: 'สีธงเรือ',
      stationsCount: 'สถานี',
      noLinesYet: 'ยังไม่มีเส้นทางบนแผนที่',
      activeBadge: 'กำลังวาด',
      deleteLine: 'ลบสายนี้',
      confirmClearAll: 'ต้องการล้างสถานีและเส้นทางทั้งหมดใช่ไหม?',
      clearAll: 'ล้างทั้งหมด',
    },
    emptyState: {
      title: 'แผนที่ว่างพร้อมให้คุณออกแบบ',
      subtitle: 'เริ่มต้นสร้างโครงข่ายรถไฟ รถไฟฟ้า รถราง รถเมล์ เรือ และรถตู้ได้จากศูนย์',
      step1: '1. กด “สร้างสายใหม่” ทางซ้าย เลือกประเภทและสี',
      step2: '2. ใช้เครื่องมือ “วางสถานี & ลากสาย” คลิกบนแผนที่',
      step3: '3. ใช้ “เพิ่ม Waypoint” คลิกบนเส้นเพื่อดัดโค้งตามถนน/แม่น้ำ',
    },
    hints: {
      select: 'โหมดเลือก: ลากสถานีหรือ Waypoint เพื่อปรับตำแหน่ง',
      drawNoLine: 'กรุณาสร้างหรือเลือกสายทางด้านซ้ายก่อนเริ่มวางสถานี',
      drawReady: 'คลิกบนแผนที่เพื่อวางสถานีและเชื่อมสายต่ออัตโนมัติ',
      waypoint: 'คลิกบนเส้นทางเพื่อเพิ่ม Waypoint (คลิกขวาที่หมุดเพื่อลบ)',
    },
    stationPrefix: 'สถานี',
    defaultLineName: 'สายใหม่',
  },
  en: {
    appName: 'metroprologue',
    tagline: 'Transit Network Sandbox',
    tools: {
      select: 'Select / Drag',
      draw: 'Draw Stations',
      waypoint: 'Add Waypoint',
      showWaypoints: 'Show Waypoints',
      hideWaypoints: 'Hide Waypoints',
      lightMode: 'Light Mode',
      darkMode: 'Dark Mode',
    },
    modes: {
      train: 'Train',
      metro: 'Metro',
      tram: 'Tram',
      bus: 'Bus',
      ferry: 'Ferry',
      van: 'Van',
    },
    grades: {
      elevated: 'Elevated',
      'at-grade': 'At-grade',
      underground: 'Underground',
    },
    sidebar: {
      linesTitle: 'All Lines',
      newLine: 'New Line',
      createLine: 'Create',
      cancel: 'Cancel',
      lineNameTh: 'Name (Thai)',
      lineNameEn: 'Name (English)',
      lineCode: 'Line Code (e.g. BTS, BL)',
      modeLabel: 'Mode',
      colorLabel: 'Line Color',
      flagColorLabel: 'Ferry Flag Color',
      stationsCount: 'stations',
      noLinesYet: 'No lines on the map yet',
      activeBadge: 'Active',
      deleteLine: 'Delete line',
      confirmClearAll: 'Clear all stations and lines from the map?',
      clearAll: 'Clear All',
    },
    emptyState: {
      title: 'Blank canvas ready to build',
      subtitle: 'Design your own train, metro, tram, bus, ferry, and van network from scratch.',
      step1: '1. Click “New Line” on the left and pick mode & color',
      step2: '2. Switch to “Draw Stations” and click on the map',
      step3: '3. Use “Add Waypoint” on any segment to bend around roads or rivers',
    },
    hints: {
      select: 'Select mode: Drag stations or waypoints to reposition',
      drawNoLine: 'Create or select a line on the left to start placing stations',
      drawReady: 'Click anywhere on the map to add & connect a station',
      waypoint: 'Click a line segment to add a waypoint (right-click a pin to remove)',
    },
    stationPrefix: 'Station',
    defaultLineName: 'New Line',
  },
};
