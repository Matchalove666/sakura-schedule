/* ============================================================================
 * i18n.js — 界面中英切换（先渲染中文，再按词典/句式替换成英文）
 * 用户自己写的课程名、教室、备注不翻译；这些节点带 data-no-i18n。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const DICT = {
    '课表': 'Timetable',
    '樱花课程表': 'Sakura Schedule',
    '樱花课程表 · Sakura Schedule': 'Sakura Schedule',
    '检测到本地数据损坏，已保留原数据副本并重建。': 'Local data was corrupted; a copy was kept and a new one rebuilt.',
    '保存失败，可能是存储空间不足，请及时导出备份。': 'Save failed (possibly full storage). Please export a backup.',
    '今日': 'Today',
    '时钟': 'Clock',
    '导入导出': 'Import & export',
    '导入': 'Import',
    '设置': 'Settings',
    '个人': 'Me',
    '支持作者': 'Support the author',
    '如果喜欢我的项目，欢迎前往 GitHub 点个 Star 支持一下～': 'If you like this project, a Star on GitHub is the best support',
    '去 GitHub 点 Star': 'Star on GitHub',
    '回到顶部': 'Back to top',
    '数据备份': 'Data backup',
    '导出备份': 'Export backup',
    '数据只存在这台设备，卸载或清缓存会丢失。': 'Data lives only on this device; uninstalling or clearing the cache will lose it.',
    '还没有备份过。': 'Not backed up yet.',
    '今天已备份。': 'Backed up today.',
    '学期开始日期': 'Term start date',
    '没识别到日期，请手动选择开学日期': 'Could not detect the date; pick the term start manually',
    '月': 'Month',
    '日': 'Day',
    '年': 'Year',
    '添加': 'Add',
    '选择一种方式': 'Choose a method',
    '新建课程': 'New course',
    '手动创建一门课': 'Create a course manually',
    '导入课程': 'Import courses',
    '从 PDF / 表格 / 分享码导入': 'Import from PDF / spreadsheet / share code',
    '学期日期': 'Term dates',
    '开学日期必填，结束日期可不填': 'Start date required, end date optional',
    '学期开始 · 必填': 'Term start · required',
    '学期结束 · 选填': 'Term end · optional',
    '我的课表': 'My timetables',
    '示例': 'Demo',
    '本周节奏': 'This week',
    '本地保存 · 无账号 · 无广告': 'Local only · no account · no ads',
    '添加课程': 'Add course',
    '本周': 'This week',
    '节课': 'periods',
    '门': 'courses',
    '节在今天': 'periods today',
    '处临时调整': 'changes',
    '无冲突': 'No conflicts',
    '临时变动': 'Changes',
    '节次': 'Period',
    '周一': 'Mon', '周二': 'Tue', '周三': 'Wed', '周四': 'Thu', '周五': 'Fri', '周六': 'Sat', '周日': 'Sun',
    '星期一': 'Monday', '星期二': 'Tuesday', '星期三': 'Wednesday', '星期四': 'Thursday',
    '星期五': 'Friday', '星期六': 'Saturday', '星期日': 'Sunday',
    '一': 'M', '二': 'T', '三': 'W', '四': 'T', '五': 'F', '六': 'S', '日': 'S',
    '临时': 'Temp',
    '正在上': 'In class',
    '今日课表': "Today's classes",
    '已结束': 'Ended',
    '进行中': 'In progress',
    '明日预告': 'Tomorrow',
    '看着时间走': 'Watch the time',
    '距离下课': 'Until class ends',
    '接下来': 'Next',
    '今天没有更多课了': 'No more classes today',
    '学期': 'Semester',
    '看今日': 'View today',
    '回到课表': 'Back to timetable',
    '明天': 'Tomorrow',
    '带得走，也带得回来': 'Take it with you',
    'LOCAL FIRST · 数据是你的': 'LOCAL FIRST · your data',
    '搬进来，也带得走': 'Bring it in, take it out',
    '门课': 'courses',
    '门课待提醒': 'courses to remind',
    '门冲突': 'conflicts',
    '个时间段': 'slots',
    '第一节': 'First',
    '最后一节': 'Last',
    '从 CSV 导入': 'Import from CSV',
    '表头：课程, 教师, 教室, 星期, 开始节次, 结束节次, 周次, 备注。周次支持 1-16、单周、1,3,5。':
      'Header: course, teacher, room, weekday, start, end, weeks, note. Weeks accept 1-16, odd, 1,3,5.',
    '或者把 CSV 文件拖到这': 'Or drop a CSV file here',
    '支持 UTF-8 编码的表格': 'UTF-8 tables only',
    '解析预览': 'Preview',
    '下模板': 'Template',
    '分享码': 'Share code',
    '把整张课表压成一段文字，发给同学粘贴即可。不经过服务器。':
      'Pack a timetable into text; send it and paste. No server.',
    '生成我的': 'Generate mine',
    '复制': 'Copy',
    '导入这段码': 'Import this code',
    '导出': 'Export',
    'CSV 给 Excel，ICS 给系统日历，JSON 用来完整备份。':
      'CSV for Excel, ICS for calendars, JSON for a full backup.',
    'CSV · 每行一个时间段，Excel / WPS 直接打开': 'CSV · one row per slot; opens in Excel / WPS',
    'ICS · 导入系统日历，提醒交给日历也行': 'ICS · import into a calendar; reminders included',
    '导出 CSV': 'Export CSV',
    '导出 ICS': 'Export ICS',
    '完整备份': 'Full backup',
    '恢复备份': 'Restore backup',
    'JSON 备份包含所有课表与设置。恢复会覆盖本地数据。':
      'The JSON backup holds all timetables and settings. Restoring overwrites local data.',
    '选择备份文件': 'Choose a backup file',
    '.json，或者拖进来': '.json, or drag it in',
    '当前版本 v1 · 仅本地存储': 'Version v1 · local storage only',
    '恢复并覆盖': 'Restore and overwrite',
    'CSV 里同一门课可以写多行（不同星期 / 节次），会合并成一门课的多时间段。所有解析都在浏览器里完成，没有请求离开这台机器。':
      'One course may span several CSV rows (different weekdays / periods) and is merged. Everything is parsed in the browser; no request leaves this device.',
    'SETTINGS · 只写在这台机器上': 'SETTINGS · written only on this device',
    '把课表调成你的样子': 'Make it yours',
    '外观': 'Appearance',
    '范围': 'Ranges',
    '提醒': 'Reminders',
    '功能': 'Features',
    '语言': 'Language',
    '数据': 'Data',
    '学期与节次': 'Term',
    '主题': 'Theme',
    '两套配色；颜色、字号、格子都能单独改。':
      'Two palettes; colors, sizes and cells are all adjustable.',
    '暮砂': 'Dusk', '傍晚 · 琥珀': 'Evening · amber',
    '樱花': 'Sakura', '春日 · 樱粉': 'Spring · sakura pink',
    '格子尺寸': 'Cell size',
    '这些设置只影响当前这张课表。': 'These apply to the current timetable only.',
    '格子高度': 'Cell height',
    '越高越松，也越要滚动': 'Taller is roomier; more scrolling',
    '格子圆角': 'Cell radius',
    '0 是直角，24 最圆': '0 is square, 24 is roundest',
    '格子不透明度': 'Cell opacity',
    '0 完全透明，100 实心': '0 is clear, 100 is solid',
    '课程字号': 'Course text size',
    '格子里的课程名大小': 'Size of the course name',
    '表头字号': 'Header text size',
    '星期与日期的大小': 'Size of weekdays and dates',
    '下方留白': 'Bottom space',
    '课表底下多留一点空': 'Extra breathing room under the grid',
    '颜色': 'Colors',
    '留空就是跟随主题；深色模式下可以勾选「覆盖」。':
      'Leave empty to follow the theme; in dark mode you can enable override.',
    '课表底色': 'Board background',
    '纯色背景，空着跟随主题': 'Solid color; empty follows the theme',
    '跟随主题': 'Use theme',
    '界面文字': 'UI text',
    '星期、节次、辅助文字': 'Weekdays, periods, secondary text',
    '课程文字': 'Course text',
    '课程名与格子内文字': 'Course names and cell text',
    '线条颜色': 'Line color',
    '网格线与课程块边框': 'Grid lines and course borders',
    '课程文字随格子颜色': 'Contrast course text',
    '深色格子自动用白字，浅色用墨色': 'White on dark cells, ink on light cells',
    '边框随课程颜色': 'Border follows course color',
    '每门课用自己的颜色描边': 'Each course outlines itself',
    '深色模式覆盖颜色': 'Override colors in dark mode',
    '夜间主题里忽略自定义颜色，保持可读': 'Ignore custom colors in Night theme for legibility',
    '格子内容': 'Cell content',
    '格子小的时候会自动省略，不用怕挤。': 'Text is trimmed automatically when space is tight.',
    '显示上课时间': 'Show class time',
    '在格子里写 08:00–09:40': 'Print 08:00–09:40 in the cell',
    '显示地点': 'Show location',
    '教室或线上链接': 'Room or online link',
    '显示教师': 'Show teacher',
    '老师姓名': 'Teacher name',
    '显示备注': 'Show note',
    '课程备注，格子有空间才显示': 'Course note, when there is room',
    '地点前加 @': 'Prefix location with @',
    '像 @教 A-302 这样': 'Like @Room A-302',
    '文字水平居中': 'Center text horizontally',
    '默认靠左': 'Left aligned by default',
    '文字竖直居中': 'Center text vertically',
    '默认贴着顶部': 'Top aligned by default',
    '显示网格线': 'Show grid lines',
    '关掉之后只剩课程块': 'Only course blocks remain',
    '虚线网格': 'Dashed grid',
    '把横线换成一小段一小段': 'Break the lines into dashes',
    '显示非本周课程': 'Show other-week courses',
    '看得见，但会淡化': 'Visible, but dimmed',
    '非本周不透明度': 'Other-week opacity',
    '0 完全看不见，100 和不淡化一样': '0 hides them, 100 looks the same',
    '详情里显示时间条': 'Show time in details',
    '课程详情顶部的时间范围': 'Time range at the top of details',
    '快捷键：← → 翻周 · T 回到本周 · Ctrl / ⌘ + K 搜索。':
      'Shortcuts: ← → week · T this week · Ctrl / ⌘ + K search.',
    '樱花课程表 · 参考 WakeUp课程表 的开源课表模型重做，只保留「几个人自己用」需要的部分：没有会员、没有广告、没有云。':
      'Sakura Schedule · rebuilt from the open WakeUp timetable model, keeping only what a few people need: no membership, no ads, no cloud.',
    '数据保存在这个浏览器的 localStorage 里。': 'Data lives in this browser\'s localStorage.',
    '开学日期决定第几周，通常填第 1 周的周一。': 'The start date sets week 1; usually the Monday of week 1.',
    '周': 'wk',
    '课表名称': 'Timetable name',
    '可以按学期或方案命名': 'Name it by term or plan',
    '开学日期': 'Start date',
    '第 1 周的周一': 'Monday of week 1',
    '学期总周数': 'Total weeks',
    '周次选择器会出现 1 到这一周': 'The week picker goes from 1 to this',
    '当前周': 'Current week',
    '可以手动指定；设成「跟随日期」就按开学日期算':
      'Pick manually; "follow date" uses the start date',
    '课表操作': 'Timetable actions',
    '复制一份做新学期，或删掉不要的': 'Copy for a new term, or delete this one',
    '复制当前': 'Copy current',
    '删除当前': 'Delete current',
    '节次时间': 'Period times',
    '每套课表可以有自己的作息，改动会立刻应用到周视图。':
      'Each timetable has its own schedule; changes apply to the grid immediately.',
    '恢复默认': 'Reset',
    '一天': 'One day',
    '结束时间可以早于下一节的开始，留出课间':
      'End times may leave a gap before the next period',
    '加一节': 'Add period',
    '显示周次': 'Week range',
    '只显示学期中的一段，翻周和选择器都会被限制在这段里。':
      'Show part of the term; week navigation is limited to it.',
    '全部': 'All',
    '从第几周开始': 'First week',
    '设成 1 就是整学期': '1 means the whole term',
    '到第几周结束': 'Last week',
    '包含这一周': 'Inclusive',
    '显示节次': 'Period range',
    '早上没课就把范围缩到下午，课表会更紧凑。':
      'Skip empty mornings to make the grid tighter.',
    '从第几节开始': 'First period',
    '左侧节次栏会跟着变': 'The period rail follows',
    '到第几节结束': 'Last period',
    '包含这一节': 'Inclusive',
    '显示星期': 'Weekday range',
    '只留工作日，或者把周日也带上。': 'Keep weekdays, or include Sunday.',
    '从周几开始': 'First weekday',
    '显示范围从这一天开始': 'Range starts from this day',
    '到周几结束': 'Last weekday',
    '包含这一天': 'Inclusive',
    '周起始日': 'Week start',
    '第一列排哪一天，之后按顺序循环': 'Which day the first column shows, then wraps around',
    '本次更新': "What's new",
    '我知道了': 'Got it',
    '工作日': 'Weekdays',
    '全周': 'Full week',
    '提示': 'Tip',
    '范围只是显示，课程和提醒都还在；把范围放宽就会回来。':
      'Ranges only hide things; courses and reminders remain. Widen the range to bring them back.',
    '上课提醒': 'Class reminders',
    '浏览器通知只在页面开着时有效；要更可靠，把课表装到桌面并允许通知。':
      'Browser notifications only work while the page is open. For reliability, install the app and allow notifications.',
    '门课待提醒': 'courses to remind',
    '开启提醒': 'Enable reminders',
    '到点弹一条': 'One notification at the time',
    '提前多久': 'Lead time',
    '上课前多少分钟提醒': 'Minutes before class',
    '准时': 'On time',
    '申请通知权限': 'Allow notifications',
    '下课提醒': 'End-of-class reminder',
    '下课时再提醒一次': 'One more notification when class ends',
    '下课后多久': 'After class',
    '0 就是准点': '0 means on time',
    '通知常驻': 'Persistent notification',
    '提醒不自动消失，要手动划掉': 'Stay until dismissed',
    '振动': 'Vibration',
    '通知到达时振动': 'Vibrate on arrival',
    '视图': 'Views',
    '关掉之后入口会消失，已经写下的数据不会被删。':
      'Turning an entry off hides it; saved data stays.',
    '今日页': 'Today page',
    '时钟页': 'Clock page',
    '导入导出页': 'Import & export page',
    '编辑': 'Editing',
    '编辑与删除课程': 'Edit and delete courses',
    '单次临时调课': 'One-off changes',
    '空格子点击新增': 'Click an empty cell to add',
    '冲突提示': 'Conflict marker',
    '当前时间线': 'Now line',
    '临时变动条': 'Change strip',
    '周统计': 'Weekly stats',
    '今日节数': 'Today count',
    '左侧节次栏': 'Period rail',
    '侧栏': 'Sidebar',
    '学期进度': 'Term progress',
    '下一节课': 'Next class',
    '顶栏': 'Top bar',
    '搜索': 'Search',
    '主题快捷切换': 'Quick theme switch',
    '键盘快捷键': 'Keyboard shortcuts',
    '过渡动画': 'Transitions',
    'CSV 导入': 'CSV import',
    'ICS 导出': 'ICS export',
    'JSON 备份': 'JSON backup',
    '日历同步': 'Calendar sync',
    '手机设置': 'Phone settings',
    '其他': 'Other',
    '提示条': 'Tip bar',
    '示例引导': 'Demo guide',
    '界面文字会立刻切换；课程名、教室这些你自己写的内容不翻译。':
      'The UI switches immediately; your course names, rooms and notes stay as typed.',
    '自动会跟随浏览器': 'Auto follows the browser',
    '自动': 'Auto',
    '中文': 'Chinese',
    '张课表': 'timetables',
    '删除这一节': 'Delete this period',
    '再想想': 'Not now',
    '确定': 'Confirm',
    '课表管理': 'Timetable manager',
    '上一周': 'Previous week',
    '下一周': 'Next week',
    '选择周次': 'Choose week',
    '切换课表': 'Switch timetable',
    '搜索课程': 'Search courses',
    '切换主题': 'Switch theme',
    '选填': 'Optional',
    '全学期': 'All weeks',
    '没找到。换个词试试，或者直接新建。': 'Nothing found. Try another word, or add a course.',
    '这一段时间在哪上': 'Where is this slot',
    '例如：数据结构': 'e.g. Data Structures',
    '例如：教 A-302': 'e.g. Room A-302',
    '例如：调课、实验室占用、老师请假': 'e.g. moved, lab, teacher away',
    '课程,教师,教室,星期,开始节次,结束节次,周次,备注': 'course,teacher,room,weekday,start,end,weeks,note',
    '在这里粘贴同学的分享码，或者点「生成」。': 'Paste a share code, or tap Generate.',
    '一天': 'One day',
    '只影响显示，不改存储': 'Display only; storage unchanged',
    '24 小时 · 19:00': '24-hour · 19:00',
    '12 小时 · 7:00 PM': '12-hour · 7:00 PM',
    '时间格式': 'Time format',
    '没有云端，删了就真没了。定期导出备份。':
      'No cloud. Deleted means gone. Export backups regularly.',
    '换新手机？数据只存在这台设备，先导出备份，到新设备再导入。':
      'Switching phones? Data lives only here — export a backup first, then import on the new device.',
    '先导出备份': 'Export first',
    '备份与恢复': 'Backup & restore',
    'JSON 含全部课表与设置': 'JSON with all timetables and settings',
    '导出备份': 'Export backup',
    '去导入页': 'Open import page',
    '清空当前课表': 'Clear this timetable',
    '只删这门课表的课程，学期设置保留': 'Delete courses only; keep term settings',
    '清空课程': 'Clear courses',
    '恢复示例数据': 'Restore demo data',
    '回到第一次打开时的样子，会覆盖全部内容':
      'Back to first launch; overwrites everything',
    '恢复示例': 'Restore demo',
    'CSV、ICS、分享码、完整备份': 'CSV, ICS, share code, full backup',
    '打开': 'Open',
    '新建课程': 'New course',
    '编辑课程': 'Edit course',
    '同一门课可以有多个时间段，比如周一上午和周三下午。':
      'A course can have several slots, e.g. Monday morning and Wednesday afternoon.',
    '课程名': 'Course name',
    '教师': 'Teacher',
    '常用地点': 'Usual location',
    '备注': 'Note',
    '新课程': 'New course',
    '时间段': 'Slot',
    '移除': 'Remove',
    '星期': 'Weekday',
    '开始': 'Start',
    '结束': 'End',
    '地点': 'Location',
    '全选': 'All',
    '单周': 'Odd',
    '双周': 'Even',
    '清空': 'Clear',
    '全学期': 'All weeks',
    '再加一个时间段': 'Add another slot',
    '取消': 'Cancel',
    '保存课程': 'Save course',
    '保存修改': 'Save changes',
    '保存': 'Save',
    '关闭': 'Close',
    '搜课程、老师、教室…': 'Search courses, teachers, rooms…',
    '各自独立，互不影响。': 'Each is independent.',
    '新建一张课表': 'New timetable',
    '跳到哪一周': 'Jump to week',
    '临时调整': 'Temporary changes',
    '只改这一次': 'Just this once',
    '停课、换教室、临时改时间，都可以只影响某一天。':
      'Cancel, move rooms or shift time for one day only.',
    '复制一门': 'Duplicate',
    '整体提前一周': 'One week earlier',
    '推后一周': 'One week later',
    '删除这门课': 'Delete this course',
    '哪一次': 'Which occurrence',
    '怎么处理': 'What to do',
    '照常': 'As usual',
    '改时间地点': 'Move time / room',
    '取消本次': 'Cancel this one',
    '一句话说明': 'Short note',
    '删除这次调整': 'Delete this change',
    '不影响其他周次': 'does not affect other weeks',
    '原定': 'was',
    '测试标题': 'Test title',
    '测试内容': 'Test content',
    '上课了': 'Class is starting',
    '下课了': 'Class is over',
    '下课': 'ends',
    '地点未填': 'No location',
    '临时调整': 'Temporary change',
    '不在手机 App 里': 'Not in the Android app',
    '正在申请日历权限…': 'Requesting calendar access…',
    '正在写入系统日历…': 'Writing to the calendar…',
    '保存失败': 'Save failed',
    '读到了': 'Read',
    '点「解析预览」看看': 'click Preview',
    '这个文件读不出来': 'Cannot read this file',
    '至少留一个时间段': 'Keep at least one slot',
    '课程名还没写': 'Course name is empty',
    '至少给它一个周次': 'Give it at least one week',
    '改好了': 'Saved',
    '添加了': 'Added',
    '删掉了': 'Deleted',
    '换成': 'Switched to',
    '这门课剩下的周次都已经过去了': 'All remaining weeks are in the past',
    '先看看': 'Look around',
    '新建我的': 'Create mine',
    '这是示例课表，课程都是假的，随便改。': 'This is a demo; edit anything.',
    '也可以直接新建一张自己的。': 'Or create your own.',
    '还没有到这一周，先看看也好。': 'This week has not started yet.',
    '这是已经过去的一周，可以翻回本周。': 'This week is past; go back to now.',
    '回到本周': 'Back to now',
    '当前周不在你设置的显示范围内，去设置里把周次范围放宽。':
      'The current week is outside your range; widen it in settings.',
    '今天 4 门 · 8 节': 'Today 4 courses · 8 periods',
    '今天的课都取消了': 'All classes today are cancelled',
    '今天没有课': 'No classes today',
    '空白也是课表的一部分。要不要提前看看这周？':
      'Empty is part of a timetable too. Look at the week?',
    '去看周视图': 'Open week view',
    '已取消': 'Cancelled',
    '空': 'Empty',
    '已上': 'done',
    '空闲': 'Free',
    '课间': 'Break',
    '周末，没有课': 'Weekend, no classes',
    '今天的课上完了': 'Classes are over',
    '好好休息': 'Rest',
    '明天没有课': 'No classes tomorrow',
    '稍后': 'Later',
    '今天还剩': 'left today',
    '今天已过': 'Today elapsed',
    '今天': 'Today',
    '没有课': 'No classes',
    '地点未填': 'No location',
    '没有填写教师与地点': 'No teacher or location',
    '课程': 'Course',
    '与': 'Conflicts with',
    '时间重叠。': 'time overlap.',
    '示例引导': 'Demo guide'
  };

  const W = {
    '星期一': 'Monday', '星期二': 'Tuesday', '星期三': 'Wednesday', '星期四': 'Thursday',
    '星期五': 'Friday', '星期六': 'Saturday', '星期日': 'Sunday',
    '周一': 'Mon', '周二': 'Tue', '周三': 'Wed', '周四': 'Thu', '周五': 'Fri', '周六': 'Sat', '周日': 'Sun'
  };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const PATTERNS = [
    [/^(\d+) 门课 · Week (\d+)$/, (m) => m[1] + ' courses · Week ' + m[2]],
    [/^(\d+) 门课 · 第 (\d+) 周$/, (m) => m[1] + ' courses · Week ' + m[2]],
    [/^(\d+) 个时间段 · 全学期$/, (m) => m[1] + ' slots · all weeks'],
    [/^(\d+) 张课表$/, (m) => (+m[1] === 1 ? '1 timetable' : m[1] + ' timetables')],
    [/^今天是第 (\d+) 周$/, (m) => 'Today is week ' + m[1]],
    [/^跟随日期（第 (\d+) 周）$/, (m) => 'Follow date (week ' + m[1] + ')'],
    [/^一天 (\d+) 节$/, (m) => m[1] + ' periods a day'],
    [/^时间段 (\d+)$/, (m) => 'Slot ' + m[1]],
    [/^(周.) · 第 (\d+)–(\d+) 节$/, (m) => (W[m[1]] || m[1]) + ' · P' + m[2] + '–' + m[3]],
    [/^(星期.) · 第 (\d+) 周$/, (m) => (W[m[1]] || m[1]) + ' · Week ' + m[2]],
    [/^P(.+) · (\d+)[-–](\d+) 周$/, (m) => 'P' + m[1] + ' · weeks ' + m[2] + '–' + m[3]],
    [/^P([\d–\-]+) · ([\d–\-]+) 周$/, (m) => 'P' + m[1] + ' · weeks ' + m[2]],
    [/^(星期.) · (.+)$/, (m) => (W[m[1]] || m[1]) + ' · ' + m[2]],
    [/^(周.) · (.+)$/, (m) => (W[m[1]] || m[1]) + ' · ' + m[2]],
    [/^第一节 (.+)$/, (m) => 'First ' + m[1]],
    [/^改到 (.*) · (.*)$/, (m) => 'Moved to ' + m[1] + ' · ' + m[2]],
    [/^本次取消 · (.*)$/, (m) => 'Cancelled · ' + m[1]],
    [/^本学期一共 (\d+) 周，现在第 (\d+) 周；当前显示第 (\d+)–(\d+) 周。$/,
      (m) => 'This term has ' + m[1] + ' weeks; now week ' + m[2] + '; showing weeks ' + m[3] + '–' + m[4] + '.'],
    [/^(P\d+)[-–](\d+) · (\d+)[-–](\d+) 周$/, (m) => m[1] + '–' + m[2] + ' · weeks ' + m[3] + '–' + m[4]],
    [/^课程,教师,教室,星期,开始节次,结束节次,周次,备注([\s\S]*)$/,
      (m) => 'course,teacher,room,weekday,start,end,weeks,note' + m[1]],
    [/^(周.) · (P.*)$/, (m) => (W[m[1]] || m[1]) + ' · ' + m[2]],
    [/^(周.) · (\d+)$/, (m) => (W[m[1]] || m[1]) + ' · ' + m[2]],
    [/^(周.) (\d+) 段课$/, (m) => (W[m[1]] || m[1]) + ' · ' + m[2] + ' blocks'],
    [/^(P\d+–\d+) · (\d+–\d+) 周$/, (m) => m[1] + ' · weeks ' + m[2]],
    [/^(\d+)\/(\d+) (周.) · 原定 (.+)$/, (m) => MON[+m[1] - 1] + ' ' + (+m[2]) + ' ' + (W[m[3]] || m[3]) + ' · was ' + m[4]],
    [/^(.+) · 还有 (\d+) 分钟$/, (m) => m[1] + ' · ' + m[2] + ' min left'],
    [/^还有 (\d+) 分钟$/, (m) => m[1] + ' min left'],
    [/^还有 (\d+) 分钟上课$/, (m) => m[1] + ' min to class'],
    [/^(.+) · (\d+:\d+) 下课$/, (m) => m[1] + ' · ends ' + m[2]],
    [/^分钟后下课$/, () => 'min left'],
    [/^颜色 (#[0-9A-Fa-f]{6})$/, (m) => 'Color ' + m[1]],
    [/^(.+) · 第 (\d+) 周 \/ 共 (\d+) 周$/, m => m[1] + ' · Week ' + m[2] + ' / ' + m[3]],
    [/^(.+) · 第 (\d+) 周$/, (m) => m[1] + ' · Week ' + m[2]],
    [/^第 (\d+) 周 \/ 共 (\d+) 周$/, (m) => 'Week ' + m[1] + ' / ' + m[2]],
    [/^第 (\d+) 周$/, (m) => 'Week ' + m[1]],
    [/^共 (\d+) 周$/, (m) => m[1] + ' weeks'],
    [/^还剩 (\d+) 周$/, (m) => m[1] + ' weeks left'],
    [/^(\d+) 周$/, (m) => m[1] + ' wks'],
    [/^(\d+) 节课$/, (m) => m[1] + ' periods'],
    [/^(\d+) 节$/, (m) => m[1] + ' periods'],
    [/^(\d+) 门课$/, (m) => m[1] + ' courses'],
    [/^(\d+) 门$/, (m) => m[1] + ' courses'],
    [/^(\d+) 个时间段$/, (m) => m[1] + ' slots'],
    [/^(\d+) 段课$/, (m) => m[1] + ' blocks'],
    [/^(\d+) 段$/, (m) => m[1] + ' blocks'],
    [/^(\d+) 张课表$/, (m) => (+m[1] === 1 ? '1 timetable' : m[1] + ' timetables')],
    [/^(\d+) 门课待提醒$/, (m) => m[1] + ' courses to remind'],
    [/^(\d+) 天前备份过。$/, (m) => 'Backed up ' + m[1] + ' days ago'],
    [/^(\d+) 处临时调整$/, (m) => m[1] + ' changes'],
    [/^(\d+) 节在今天$/, (m) => m[1] + ' today'],
    [/^(\d+) 门冲突$/, (m) => m[1] + ' conflicts'],
    [/^今天 (\d+) 门 · (\d+) 节$/, (m) => 'Today ' + m[1] + ' courses · ' + m[2] + ' periods'],
    [/^(\d+) 节 · 已上 (\d+) 节$/, (m) => m[1] + ' periods · ' + m[2] + ' done'],
    [/^第 (\d+) \/ (\d+) 周$/, (m) => 'Week ' + m[1] + ' / ' + m[2]],
    [/^第 (\d+)–(\d+) 节$/, (m) => 'P' + m[1] + '–' + m[2]],
    [/^第 (\d+) 节$/, (m) => 'P' + m[1]],
    [/^第 (.+) 节$/, (m) => 'P' + m[1]],
    [/^(\d+)–(\d+) 周$/, (m) => 'Weeks ' + m[1] + '–' + m[2]],
    [/^(\d+)–(\d+) 节$/, (m) => 'P' + m[1] + '–' + m[2]],
    [/^(\d+) 个时间段 · (.+)$/, (m) => m[1] + ' slots · ' + m[2]],
    [/^(\d+) 分$/, (m) => m[1] + ' min'],
    [/^(\d+) 分钟后下课$/, (m) => 'Ends in ' + m[1] + ' min'],
    [/^(\d+) 分钟$/, (m) => m[1] + ' min'],
    [/^提前 (\d+) 分钟$/, (m) => m[1] + ' min before'],
    [/^(\d+) 小时(?: (\d+) 分)?$/, (m) => m[2] ? m[1] + ' h ' + m[2] + ' min' : m[1] + ' h'],
    [/^(\d+) 年 (\d+) 月 (\d+) 日 · (星期.)$/, (m) => MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] + ' · ' + (W[m[4]] || m[4])],
    [/^(\d+) 月 (\d+) 日 · (星期.)$/, (m) => MON[+m[1] - 1] + ' ' + (+m[2]) + ' · ' + (W[m[3]] || m[3])],
    [/^(\d+)\/(\d+) (星期.) · 原定 (.+)$/, (m) => MON[+m[1] - 1] + ' ' + (+m[2]) + ' ' + (W[m[3]] || m[3]) + ' · was ' + m[4]],
    [/^(\d+) 门课 · 第 (\d+) 周$/, (m) => m[1] + ' courses · Week ' + m[2]],
    [/^(\d+) 个时间段 · 全学期$/, (m) => m[1] + ' slots · all weeks'],
    [/^(\d+) 岁$/, (m) => m[1] + ' yrs'],
    [/^最后一节 (.*) 下课$/, (m) => 'Last ends ' + m[1]],
    [/^(.+) 下课 · (.+)$/, (m) => 'Ends ' + m[1] + ' · ' + m[2]],
    [/^(.+) 下课$/, (m) => 'Ends ' + m[1]],
    [/^(.+) · 不影响其他周次$/, (m) => m[1] + ' · this occurrence only'],
    [/^(\d+) 节 · 已上 (\d+) 节$/, (m) => m[1] + ' periods · ' + m[2] + ' done'],
    [/^第 (\d+) 节开始$/, (m) => 'Period ' + m[1] + ' start'],
    [/^第 (\d+) 节结束$/, (m) => 'Period ' + m[1] + ' end'],
    [/^第 (\d+)–(\d+) 节 · (.+)$/, (m) => 'P' + m[1] + '–' + m[2] + ' · ' + m[3]],
    [/^(.+) · 第 (\d+)–(\d+) 节$/, (m) => m[1] + ' · P' + m[2] + '–' + m[3]],
    [/^(.+) · 第 (\d+) 节$/, (m) => m[1] + ' · P' + m[2]],
    [/^(.+) · (星期.)$/, (m) => m[1] + ' · ' + (W[m[2]] || m[2])],
    [/^(星期[一二三四五六日])$/, (m) => W[m[1]] || m[1]],
    [/^(.+)段$/, (m) => m[1] + ' blocks'],
    [/^(\d+)门$/, (m) => m[1] + ' courses'],
    [/^(\d+)节$/, (m) => m[1] + ' periods'],
    [/^(\d+)周$/, (m) => m[1] + ' wks']
  ];

  function currentLang() {
    const l = (global.SakuraStore && global.SakuraStore.settings && global.SakuraStore.settings.lang) || 'auto';
    if (l === 'zh' || l === 'en') return l;
    return String(navigator.language || 'zh').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
  }

  const missing = new Set();
  let collect = false;

  function translate(raw) {
    if (!raw) return raw;
    const s = String(raw);
    const lead = (s.match(/^\s*/) || [''])[0];
    const tail = (s.match(/\s*$/) || [''])[0];
    const core = s.trim();
    if (!core) return raw;
    let out = DICT[core];
    if (!out) {
      for (let i = 0; i < PATTERNS.length; i++) {
        const re = PATTERNS[i][0];
        const m = core.match(re);
        if (m) {
          out = typeof PATTERNS[i][1] === 'function' ? PATTERNS[i][1](m) : core.replace(re, PATTERNS[i][1]);
          break;
        }
      }
    }
    /* 收集未翻译的中文词条，用于开发期发现 i18n 缺口（仅英文模式启用） */
    if (collect && !out && /[\u4e00-\u9fff]/.test(core)) missing.add(core);
    return out ? lead + out + tail : raw;
  }

  function to12(text) {
    return text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (all, h, mi) => {
      let n = Number(h);
      const ap = n >= 12 ? 'PM' : 'AM';
      n = n % 12;
      if (n === 0) n = 12;
      return n + ':' + mi + ' ' + ap;
    });
  }

  function apply(root) {
    if (!root) return;
    const lang = currentLang();
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    const en = lang === 'en';
    collect = en;
    if (en) missing.clear();
    const twelve = global.SakuraStore && global.SakuraStore.settings.timeFormat === '12';
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(node => {
      const p = node.parentElement;
      if (!p || p.closest('[data-no-i18n], script, style, textarea')) return;
      let v = en ? translate(node.nodeValue) : node.nodeValue;
      if (twelve) v = to12(v);
      if (v !== node.nodeValue) node.nodeValue = v;
    });
    if (!en) return;
    root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el => {
      if (el.closest('[data-no-i18n], .block, .sched-item, .mini-card, .wc-item, .ovr-row, .kv, .preview-card, .search-result, .day-row')) return;
      ['placeholder', 'title', 'aria-label'].forEach(attr => {
        const value = el.getAttribute(attr);
        if (!value) return;
        const at = value.charAt(0) === '@';
        const out = translate(at ? value.slice(1) : value);
        if (out !== value) el.setAttribute(attr, at ? '@' + out : out);
      });
    });
    if (missing.size) {
      console.warn('[i18n] 未翻译词条 ' + missing.size + ' 个（样例）:', [...missing].slice(0, 20).join(' / '));
    }
    collect = false;
  }

  function setLang() {
    const lang = currentLang();
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = lang === 'en' ? 'Sakura Schedule' : '樱花课程表 · Sakura Schedule';
  }

  global.SakuraI18n = {
    currentLang,
    translate,
    apply,
    setLang,
    to12,
    beginCollect() { missing.clear(); collect = true; },
    missingKeys() { return [...missing]; },
    dict: DICT
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SakuraI18n;
})(typeof window !== 'undefined' ? window : globalThis);
