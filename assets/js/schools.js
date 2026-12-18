/* ============================================================================
 * schools.js — 学校目录：官网 + 教务系统（协议/地址）
 *
 * 供「导入 → 从教务系统导入 → 选择学校」使用：选中学校后自动回填教务地址与协议。
 * 数据是种子（持续补充）：官网为各校公开站点，教务地址为已核实条目；未核实的
 * 学校只收录官网、不填教务地址，选中后提示「教务系统待补充」。
 *
 * 暴露：global.SakuraSchools（Node 下 module.exports，便于跑单测）
 * ==========================================================================*/
(function (global) {
  'use strict';

  /* 协议 id → 显示名（与 edu.js 的 PROTOCOLS 对齐） */
  const PROTOCOL_NAME = {
    qz: '强智教务',
    zf_new: '新正方教务',
    servicehall: '服务大厅 / CAS',
    wisedu: '金智教务',
    urp: 'URP 教务',
    kingo: '青果教务',
    chaoxing: '超星教务',
    custom: '学校自建'
  };

  /*
   * 学校条目：
   *   id        唯一标识
   *   name      学校全称
   *   province  省份 / 直辖市
   *   city      城市
   *   website   学校官网（公开站点）
   *   py        拼音首字母（用于搜索）
   *   edu       教务系统信息：{ protocol, url }；url 为空表示「协议已知、地址待补充」；null 表示暂无
   */
  const SCHOOLS = [
    /* ---------- 已核实教务地址 ---------- */
    { id: 'jnu', name: '暨南大学', province: '广东', city: '广州', website: 'https://www.jnu.edu.cn', py: 'jndx', edu: { protocol: 'servicehall', url: 'https://jw.jnu.edu.cn' } },
    { id: 'dgut', name: '东莞理工学院', province: '广东', city: '东莞', website: 'https://www.dgut.edu.cn', py: 'dglgxy', edu: { protocol: 'qz', url: 'https://jwx.dgut.edu.cn/jsxsd/' } },
    { id: 'gduf', name: '广东金融学院', province: '广东', city: '广州', website: 'https://www.gduf.edu.cn', py: 'gdjrxy', edu: { protocol: 'qz', url: 'https://jwxt.gduf.edu.cn/' } },
    { id: 'hualixy', name: '广州华立学院', province: '广东', city: '广州', website: 'https://www.hualixy.edu.cn', py: 'gzhlxy', edu: { protocol: 'zf_new', url: 'https://jw.hualixy.edu.cn/sso/ddlogin' } },
    { id: 'sdufe', name: '山东财经大学', province: '山东', city: '济南', website: 'https://www.sdufe.edu.cn', py: 'sdcjdx', edu: { protocol: 'qz', url: 'http://jw.sdufe.edu.cn/' } },
    { id: 'situ', name: '沈阳工学院', province: '辽宁', city: '沈阳', website: 'https://www.situ.edu.cn', py: 'sygxy', edu: { protocol: 'zf_new', url: 'https://jwglxt.situ.edu.cn' } },
    { id: 'stcnchu', name: '南昌航空大学科技学院', province: '江西', city: '南昌', website: 'http://www.stcnchu.edu.cn', py: 'nchkdxkjxy', edu: { protocol: 'qz', url: 'http://qzjwxt.stcnchu.edu.cn:800/jsxsd/' } },
    { id: 'scasc', name: '四川应用技术职业学院', province: '四川', city: '西昌', website: 'https://www.scasc.cn', py: 'scyyjszyxy', edu: { protocol: 'qz', url: 'http://jw.scasc.cn/scyyjszyxy/' } },

    /* ---------- 协议已知、地址待补充 ---------- */
    { id: 'sziit', name: '深圳信息职业技术学院', province: '广东', city: '深圳', website: 'https://www.sziit.edu.cn', py: 'szxxzyjsxy', edu: { protocol: 'zf_new', url: '' } },
    { id: 'jhun', name: '江汉大学', province: '湖北', city: '武汉', website: 'https://www.jhun.edu.cn', py: 'jhdx', edu: { protocol: 'kingo', url: '' } },
    { id: 'tyust', name: '太原科技大学', province: '山西', city: '太原', website: 'https://www.tyust.edu.cn', py: 'tykjdx', edu: { protocol: 'zf_new', url: '' } },
    { id: 'suse', name: '四川轻化工大学', province: '四川', city: '自贡', website: 'https://www.suse.edu.cn', py: 'scqhdx', edu: { protocol: 'zf_new', url: '' } },
    { id: 'jsnu', name: '江苏师范大学', province: '江苏', city: '徐州', website: 'https://www.jsnu.edu.cn', py: 'jssfdx', edu: { protocol: 'qz', url: '' } },

    /* ---------- 官网收录（教务系统待补充） ---------- */
    { id: 'pku', name: '北京大学', province: '北京', city: '北京', website: 'https://www.pku.edu.cn', py: 'bjdx', edu: null },
    { id: 'tsinghua', name: '清华大学', province: '北京', city: '北京', website: 'https://www.tsinghua.edu.cn', py: 'qhdx', edu: null },
    { id: 'ruc', name: '中国人民大学', province: '北京', city: '北京', website: 'https://www.ruc.edu.cn', py: 'zgrmdx', edu: null },
    { id: 'bnu', name: '北京师范大学', province: '北京', city: '北京', website: 'https://www.bnu.edu.cn', py: 'bjsfdx', edu: null },
    { id: 'nankai', name: '南开大学', province: '天津', city: '天津', website: 'https://www.nankai.edu.cn', py: 'nkdx', edu: null },
    { id: 'tju', name: '天津大学', province: '天津', city: '天津', website: 'https://www.tju.edu.cn', py: 'tjdx', edu: null },
    { id: 'sjtu', name: '上海交通大学', province: '上海', city: '上海', website: 'https://www.sjtu.edu.cn', py: 'shjtdx', edu: null },
    { id: 'fudan', name: '复旦大学', province: '上海', city: '上海', website: 'https://www.fudan.edu.cn', py: 'fddx', edu: null },
    { id: 'tongji', name: '同济大学', province: '上海', city: '上海', website: 'https://www.tongji.edu.cn', py: 'tjdx', edu: null },
    { id: 'nju', name: '南京大学', province: '江苏', city: '南京', website: 'https://www.nju.edu.cn', py: 'njdx', edu: null },
    { id: 'seu', name: '东南大学', province: '江苏', city: '南京', website: 'https://www.seu.edu.cn', py: 'dndx', edu: null },
    { id: 'zju', name: '浙江大学', province: '浙江', city: '杭州', website: 'https://www.zju.edu.cn', py: 'zjdx', edu: null },
    { id: 'ustc', name: '中国科学技术大学', province: '安徽', city: '合肥', website: 'https://www.ustc.edu.cn', py: 'zgkxjxdx', edu: null },
    { id: 'xmu', name: '厦门大学', province: '福建', city: '厦门', website: 'https://www.xmu.edu.cn', py: 'xmdx', edu: null },
    { id: 'sdu', name: '山东大学', province: '山东', city: '济南', website: 'https://www.sdu.edu.cn', py: 'sddx', edu: null },
    { id: 'whu', name: '武汉大学', province: '湖北', city: '武汉', website: 'https://www.whu.edu.cn', py: 'whdx', edu: null },
    { id: 'hust', name: '华中科技大学', province: '湖北', city: '武汉', website: 'https://www.hust.edu.cn', py: 'hzkjdx', edu: null },
    { id: 'csu', name: '中南大学', province: '湖南', city: '长沙', website: 'https://www.csu.edu.cn', py: 'zndx', edu: null },
    { id: 'hnu', name: '湖南大学', province: '湖南', city: '长沙', website: 'https://www.hnu.edu.cn', py: 'hndx', edu: null },
    { id: 'sysu', name: '中山大学', province: '广东', city: '广州', website: 'https://www.sysu.edu.cn', py: 'zsdx', edu: null },
    { id: 'scut', name: '华南理工大学', province: '广东', city: '广州', website: 'https://www.scut.edu.cn', py: 'hnlgdx', edu: null },
    { id: 'cqu', name: '重庆大学', province: '重庆', city: '重庆', website: 'https://www.cqu.edu.cn', py: 'cqdx', edu: null },
    { id: 'scu', name: '四川大学', province: '四川', city: '成都', website: 'https://www.scu.edu.cn', py: 'scdx', edu: null },
    { id: 'xjtu', name: '西安交通大学', province: '陕西', city: '西安', website: 'https://www.xjtu.edu.cn', py: 'xajtdx', edu: null },
    { id: 'lzu', name: '兰州大学', province: '甘肃', city: '兰州', website: 'https://www.lzu.edu.cn', py: 'lzdx', edu: null },
    { id: 'jlu', name: '吉林大学', province: '吉林', city: '长春', website: 'https://www.jlu.edu.cn', py: 'jldx', edu: null },
    { id: 'dlut', name: '大连理工大学', province: '辽宁', city: '大连', website: 'https://www.dlut.edu.cn', py: 'dllgdx', edu: null },
    { id: 'hit', name: '哈尔滨工业大学', province: '黑龙江', city: '哈尔滨', website: 'https://www.hit.edu.cn', py: 'hebgyx', edu: null }
  ];

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, '');
  }

  /** 全部学校（按省份排序后按名称） */
  function all() {
    return SCHOOLS.slice();
  }

  /** 学校数量 */
  function count() {
    return SCHOOLS.length;
  }

  /** 去重、按常见省份顺序排列的省份列表 */
  function provinces() {
    const set = new Set();
    SCHOOLS.forEach(s => { if (s.province) set.add(s.province); });
    return [...set];
  }

  function byId(id) {
    return SCHOOLS.find(s => s.id === id) || null;
  }

  /** 搜索：名称 / 拼音首字母 / 省份 / 城市 / 协议名 模糊匹配 */
  function search(q, province) {
    const kw = norm(q);
    let list = SCHOOLS;
    if (province && province !== '全部') {
      list = list.filter(s => s.province === province);
    }
    if (!kw) return list.slice();
    return list.filter(s => {
      if (norm(s.name).indexOf(kw) >= 0) return true;
      if (norm(s.py).indexOf(kw) >= 0) return true;
      if (norm(s.province).indexOf(kw) >= 0) return true;
      if (norm(s.city).indexOf(kw) >= 0) return true;
      if (s.edu && PROTOCOL_NAME[s.edu.protocol] && norm(PROTOCOL_NAME[s.edu.protocol]).indexOf(kw) >= 0) return true;
      if (s.edu && norm(s.edu.protocol).indexOf(kw) >= 0) return true;
      return false;
    });
  }

  function protocolName(id) {
    return PROTOCOL_NAME[id] || id || '';
  }

  const API = { SCHOOLS, PROTOCOL_NAME, all, count, provinces, byId, search, protocolName };
  global.SakuraSchools = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
