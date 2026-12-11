/* =====================================================================
 * LIFU Human Brain Atlas — 数据层
 * 所有解剖坐标为 MNI152 右侧近似值 [x, y, z]，单位 mm。
 * vol = 单侧结构体积的量级估计 (mm^3)，用于计算焦域/核团选择性比。
 * 数值来源于公开文献的常用取值，属工程估算口径，实施前须回原文核对。
 * ===================================================================== */

const ATLAS = {
  meta: {
    version: '0.9.0',
    updated: '2026-09',
    c_brain: 1500,        // m/s
    rhoC: 1.5e6,          // Rayl，脑组织声阻抗
    heatCap: 3.8e6,       // J/(m^3·K)
    absorb: 0.3,          // dB/cm/MHz，脑组织吸收
    skullAtten: 20,       // dB/cm/MHz，颅骨衰减系数（可调）
    skullRefl: 2.5        // dB，界面反射损失
  },

  indications: ['疼痛', '成瘾', '抑郁', '焦虑', 'PTSD', '强迫症', '失眠', '帕金森', '震颤', '肌张力障碍', '癫痫', '意识障碍', '认知衰退', '记忆', '卒中康复', '触觉', '自主神经', '表现增强', '靶点验证'],

  groups: [
    { id: 'cortex',    zh: '皮层靶点',        en: 'Cortical',        hue: 190 },
    { id: 'thalamus',  zh: '丘脑核团',        en: 'Thalamic',        hue: 205 },
    { id: 'bg',        zh: '基底节',          en: 'Basal ganglia',   hue: 275 },
    { id: 'limbic',    zh: '边缘系统',        en: 'Limbic',          hue: 330 },
    { id: 'stem',      zh: '脑干与神经调质核团', en: 'Brainstem / modulatory', hue: 30 },
    { id: 'hypo',      zh: '下丘脑与基底前脑', en: 'Hypothalamic / BF', hue: 55 },
    { id: 'cbm',       zh: '小脑',            en: 'Cerebellar',      hue: 155 }
  ],

  // 递质编码：决定环路图中连线的颜色与符号
  nt: {
    glu:  { zh: '谷氨酸',   sign: '+', color: '#F0A64B' },
    gaba: { zh: 'GABA',     sign: '−', color: '#4B8FF0' },
    da:   { zh: '多巴胺',   sign: '±', color: '#D45FD4' },
    ach:  { zh: '乙酰胆碱', sign: '+', color: '#5BD08A' },
    na:   { zh: '去甲肾上腺素', sign: '±', color: '#F06B6B' },
    ht:   { zh: '5-HT',     sign: '±', color: '#8B7BE8' },
    ox:   { zh: 'Orexin',   sign: '+', color: '#E8C24B' },
    mix:  { zh: '混合',     sign: '·', color: '#7A8794' }
  },

  targets: [
    /* ---------- 皮层 ---------- */
    {
      id: 'M1', abbr: 'M1', zh: '初级运动皮层（手结区）', en: 'Primary motor cortex',
      group: 'cortex', mni: [37, -22, 58], vol: 2000, window: 'vertex',
      effect: '改变皮质脊髓兴奋性，MEP 波幅升高或降低取决于脉冲序列；可用作参数-方向关系的人体读出靶点。',
      direction: '双向（参数依赖）',
      indications: ['卒中康复', '靶点验证'],
      circuits: ['bg_motor', 'drtt'],
      evidence: [
        { t: 'Legon / Fomenko 等：M1 tFUS 对 TMS-MEP 的调制', y: 2020, n: 20, o: 'MEP 波幅可被抑制，效应随占空比变化', lvl: '人体' }
      ],
      caveat: '浅表靶点，驻波与颅内反射干扰显著；须做听觉混淆对照（隐蔽声掩蔽或主动 sham）。'
    },
    {
      id: 'S1', abbr: 'S1', zh: '初级体感皮层', en: 'Primary somatosensory cortex',
      group: 'cortex', mni: [42, -28, 56], vol: 2500, window: 'vertex',
      effect: '抑制体感诱发电位（SEP）成分，同时提高两点辨别与频率辨别成绩——抑制振幅与改善行为并存。',
      direction: '抑制为主',
      indications: ['疼痛', '触觉'],
      circuits: ['pain_desc'],
      evidence: [
        { t: 'Legon 等 Nat Neurosci：500 kHz 靶向 S1', y: 2014, n: 45, o: 'SEP 波幅下降，触觉辨别改善', lvl: '人体' }
      ],
      caveat: '经典的"抑制电生理却改善行为"范式，说明单一方向标签不足以描述 LIFU 效应。'
    },
    {
      id: 'dlPFC', abbr: 'dlPFC', zh: '背外侧前额叶', en: 'Dorsolateral prefrontal cortex',
      group: 'cortex', mni: [40, 38, 30], vol: 8000, window: 'frontal',
      effect: '调节情绪调控与执行控制网络，报告情绪、警觉度与工作记忆的短时变化。',
      direction: '双向（参数依赖）',
      indications: ['抑郁', '焦虑', '表现增强'],
      circuits: ['dmn', 'salience'],
      evidence: [
        { t: 'Sanguinetti 等：右侧额下回/前额叶 tFUS', y: 2020, n: 24, o: '情绪自评改善，功能连接变化', lvl: '人体' }
      ],
      caveat: '与 TMS 直接竞争的靶点；LIFU 的差异化不在此，而在其下的深部结构。'
    },
    {
      id: 'rIFG', abbr: 'rIFG', zh: '右侧额下回', en: 'Right inferior frontal gyrus',
      group: 'cortex', mni: [48, 28, 4], vol: 4000, window: 'temporal',
      effect: '影响反应抑制与情绪评价，是较早验证的人体情绪调控靶点。',
      direction: '抑制为主',
      indications: ['焦虑', '表现增强'],
      circuits: ['salience'],
      evidence: [{ t: 'Sanguinetti / Reznik 等', y: 2020, n: 24, o: '情绪与警觉自评改善', lvl: '人体' }],
      caveat: '颞窗入路可达，声程短，是消费级设备的现实候选。'
    },
    {
      id: 'dACC', abbr: 'dACC', zh: '背侧前扣带回', en: 'Dorsal anterior cingulate',
      group: 'cortex', mni: [6, 22, 32], vol: 4000, window: 'frontal',
      effect: '疼痛的情绪-动机成分与冲突监控的核心节点；θ-burst 序列可产生数十分钟量级的离线效应。',
      direction: '离线抑制（θ-burst）',
      indications: ['疼痛', '成瘾', '焦虑'],
      circuits: ['salience', 'pain_desc', 'cstc'],
      evidence: [
        { t: 'Fouragnan / Verhagen 等（猕猴）ACC 离线效应', y: 2019, n: null, o: '价值-决策行为改变，效应持续 >1h', lvl: '灵长类' },
        { t: '人体 ACC θ-burst TUS 系列研究', y: 2023, n: null, o: '功能连接与疼痛评分变化', lvl: '人体' }
      ],
      caveat: '中线深度较大且经额窗需穿过额窦附近；声程规划须逐个体建模。'
    },
    {
      id: 'sgACC', abbr: 'sgACC', zh: '膝下扣带回 (BA25)', en: 'Subgenual cingulate',
      group: 'cortex', mni: [4, 26, -10], vol: 1500, window: 'frontal',
      effect: 'DBS 治疗难治性抑郁的经典靶点，LIFU 的无创对应方案。',
      direction: '抑制假设',
      indications: ['抑郁'],
      circuits: ['dmn', 'habenula'],
      evidence: [{ t: '由 DBS 靶点外推，LIFU 人体直接证据仍有限', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '位置低、邻近眶额与颅底气房，声窗选择困难，是工程上最难的皮层靶点之一。'
    },
    {
      id: 'AI', abbr: 'AI', zh: '前岛叶', en: 'Anterior insula',
      group: 'cortex', mni: [36, 18, -2], vol: 3000, window: 'temporal',
      effect: '降低疼痛主观评分与疼痛诱发电位；同时调制心率变异性等自主指标。',
      direction: '抑制为主',
      indications: ['疼痛', '成瘾', '焦虑', '自主神经'],
      circuits: ['salience', 'pain_desc', 'reward'],
      evidence: [
        { t: 'Legon 组：岛叶 tFUS 与疼痛感知', y: 2023, n: 23, o: '热痛评分下降，痛诱发电位改变', lvl: '人体' },
        { t: 'Strohman 等：岛叶 tFUS 与心率变异性', y: 2024, n: null, o: 'HRV 与自主指标变化', lvl: '人体' }
      ],
      caveat: '颞窗正对，深度约 35–45 mm，是 LIFU 相对 TMS 最有说服力的差异化靶点之一。'
    },
    {
      id: 'PI', abbr: 'PI', zh: '后岛叶', en: 'Posterior insula',
      group: 'cortex', mni: [38, -14, 6], vol: 2500, window: 'temporal',
      effect: '承载伤害性感受的辨别成分，与前岛叶分工不同。',
      direction: '抑制为主',
      indications: ['疼痛'],
      circuits: ['pain_desc', 'salience'],
      evidence: [{ t: '岛叶亚区分离刺激研究', y: 2023, n: null, o: '前后岛叶效应可分离', lvl: '人体' }],
      caveat: '与前岛叶间距约 25 mm，500 kHz 轴向焦域 ~20 mm，亚区分离处于分辨率极限。'
    },
    {
      id: 'PCC', abbr: 'PCC/Prec', zh: '后扣带/楔前叶', en: 'Posterior cingulate / precuneus',
      group: 'cortex', mni: [4, -58, 32], vol: 6000, window: 'vertex',
      effect: '默认网络核心枢纽；离线序列可提高局部 GABA 浓度并改变网络连接。',
      direction: '离线抑制',
      indications: ['抑郁', '意识障碍'],
      circuits: ['dmn'],
      evidence: [
        { t: 'Yaakub 等 Nat Commun：深部皮层区离线 TUS', y: 2023, n: 24, o: 'GABA 升高、功能连接改变，持续 >1h', lvl: '人体' }
      ],
      caveat: '顶窗颅骨较厚（6–8 mm），插入损失高于颞窗。'
    },
    {
      id: 'V1', abbr: 'V1', zh: '初级视皮层', en: 'Primary visual cortex',
      group: 'cortex', mni: [8, -92, 2], vol: 8000, window: 'occipital',
      effect: '作为 LGN 靶向的下游读出：LGN 刺激后 V1 活动改变可作为靶点验证指标。',
      direction: '读出通道',
      indications: ['靶点验证'],
      circuits: ['visual'],
      evidence: [{ t: '256 阵元头盔式 TUS 系统 (555 kHz) 的 LGN→V1 验证', y: 2025, n: null, o: 'θ-burst 后 V1 活动下降并持续 ≥40 min', lvl: '人体' }],
      caveat: '枕骨最厚（7–10 mm），且个体差异大。'
    },
    {
      id: 'ErC', abbr: 'ErC', zh: '内嗅皮层', en: 'Entorhinal cortex',
      group: 'cortex', mni: [24, -8, -30], vol: 1800, window: 'temporal',
      effect: '灌注选择性升高，与记忆环路的入口调控相关。',
      direction: '灌注升高',
      indications: ['记忆', '认知衰退'],
      circuits: ['papez'],
      evidence: [{ t: 'Kuhn 等 Front Neural Circuits：杏仁核与内嗅皮层 tFUS', y: 2023, n: 16, o: '靶区灌注选择性升高，对侧同源区无变化', lvl: '人体' }],
      caveat: '位置贴近颅底，入射角与骨性结构限制大。'
    },

    /* ---------- 丘脑 ---------- */
    {
      id: 'THA', abbr: 'THA', zh: '丘脑（整体）', en: 'Thalamus',
      group: 'thalamus', mni: [12, -20, 8], vol: 6800, window: 'temporal',
      effect: '感觉中继与皮层节律的门控；整体刺激改变体感诱发电位与疼痛阈值。',
      direction: '抑制为主',
      indications: ['疼痛', '意识障碍', '癫痫'],
      circuits: ['aras', 'cstc', 'pain_desc'],
      evidence: [
        { t: 'Legon 等：丘脑 tFUS 对 SEP P14 成分的抑制', y: 2018, n: null, o: 'P14 波幅下降', lvl: '人体' },
        { t: 'Badran 等：前丘脑 tFUS 与疼痛阈值', y: 2020, n: null, o: '疼痛阈值改变', lvl: '人体' }
      ],
      caveat: '"丘脑"不是一个靶点。500 kHz 焦域轴向约 20 mm，覆盖多个功能相反的核团，方向性来自加权和而非单核团激活。'
    },
    {
      id: 'CL', abbr: 'CL', zh: '丘脑中央外侧核（板内核群）', en: 'Central lateral nucleus',
      group: 'thalamus', mni: [8, -20, 12], vol: 80, window: 'temporal',
      effect: '意识水平的丘脑门控节点；小样本报道刺激后意识障碍患者行为评分改善。',
      direction: '兴奋假设',
      indications: ['意识障碍'],
      circuits: ['aras'],
      evidence: [
        { t: 'Monti 等：丘脑 CL 超声刺激用于意识障碍', y: 2016, n: 1, o: 'CRS-R 评分改善（个案）', lvl: '个案' },
        { t: 'Cain / Monti 等后续队列', y: 2021, n: null, o: '部分患者行为学改善', lvl: '小样本' }
      ],
      caveat: '核团 ~80 mm³，500 kHz 焦域 ~100 mm³，选择性比接近 1 只是巧合于轴向拉伸方向；实际覆盖整个板内核群。'
    },
    {
      id: 'ANT', abbr: 'ANT', zh: '丘脑前核', en: 'Anterior nucleus of thalamus',
      group: 'thalamus', mni: [6, -4, 12], vol: 130, window: 'vertex',
      effect: 'Papez 环路的丘脑节点，癫痫 DBS 的获批靶点。',
      direction: '抑制假设',
      indications: ['癫痫', '记忆'],
      circuits: ['papez'],
      evidence: [{ t: '由 ANT-DBS（SANTE 试验）外推', y: null, n: null, o: 'LIFU 直接证据有限', lvl: '外推' }],
      caveat: '与穹窿、乳头丘脑束毗邻，焦域必然同时覆盖白质束。'
    },
    {
      id: 'VIM', abbr: 'VIM', zh: '丘脑腹中间核', en: 'Ventral intermediate nucleus',
      group: 'thalamus', mni: [13, -18, 2], vol: 70, window: 'vertex',
      effect: '震颤环路的关键中继；低功率非消融性刺激可产生持续的震颤减轻。',
      direction: '抑制',
      indications: ['震颤', '帕金森'],
      circuits: ['drtt'],
      evidence: [
        { t: 'MRgFUS 阵列低功率非热刺激 VIM 与 DRT 束', y: 2024, n: null, o: '震颤持续减轻', lvl: '人体' },
        { t: 'MRgFUS 丘脑切开术（消融，非 LIFU）', y: null, n: null, o: '已获批适应症，作为疗效上限参照', lvl: '获批' }
      ],
      caveat: '与 MRgFUS 消融路线直接竞争：LIFU 的价值主张必须是可逆、可重复与门诊化，而非疗效更强。'
    },
    {
      id: 'LGN', abbr: 'LGN', zh: '外侧膝状体', en: 'Lateral geniculate nucleus',
      group: 'thalamus', mni: [23, -26, -6], vol: 120, window: 'temporal',
      effect: '视觉通路中继；θ-burst 序列后下游 V1 活动降低并持续 ≥40 分钟，是深部靶点特异性的干净证明。',
      direction: '离线抑制',
      indications: ['靶点验证'],
      circuits: ['visual'],
      evidence: [{ t: '555 kHz 256 阵元头盔系统 + 实时 fMRI', y: 2025, n: null, o: 'LGN 特异性调制，对照区无效应', lvl: '人体' }],
      caveat: '此研究是目前"深部核团特异性"最有说服力的人体证据链，值得作为技术路线的对标基准。'
    },
    {
      id: 'MD', abbr: 'MD', zh: '丘脑背内侧核', en: 'Mediodorsal nucleus',
      group: 'thalamus', mni: [6, -16, 8], vol: 700, window: 'vertex',
      effect: '前额叶-丘脑环路节点，与执行功能、情绪加工相关。',
      direction: '双向',
      indications: ['抑郁', '表现增强'],
      circuits: ['cstc', 'dmn'],
      evidence: [{ t: '直接人体 LIFU 证据有限', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '与 CL 相距不足 8 mm，常规参数下二者无法分离。'
    },
    {
      id: 'VPL', abbr: 'VPL', zh: '腹后外侧核', en: 'Ventral posterolateral nucleus',
      group: 'thalamus', mni: [16, -20, 4], vol: 800, window: 'vertex',
      effect: '躯体感觉的丘脑中继，疼痛信号上行的必经节点。',
      direction: '抑制为主',
      indications: ['疼痛', '触觉'],
      circuits: ['pain_desc'],
      evidence: [{ t: '丘脑感觉核 tFUS 系列', y: 2018, n: null, o: 'SEP 成分调制', lvl: '人体' }],
      caveat: '经顶窗入路声程约 55–65 mm。'
    },

    /* ---------- 基底节 ---------- */
    {
      id: 'GPi', abbr: 'GPi', zh: '苍白球内侧部', en: 'Globus pallidus internus',
      group: 'bg', mni: [20, -3, -2], vol: 550, window: 'temporal',
      effect: '基底节输出核团；已用植入 DBS 电极直接记录到超声刺激引起的局部场电位改变，是最硬的靶点接合证据。',
      direction: '抑制为主',
      indications: ['帕金森', '肌张力障碍'],
      circuits: ['bg_motor'],
      evidence: [
        { t: 'Darmani 等 Nat Commun：GPi TUS + 植入 DBS 电极记录', y: 2025, n: 10, o: '刺激期间及后 1h 内局部场电位改变，具靶点特异性', lvl: '人体（侵入式验证）' }
      ],
      caveat: '这项研究之所以关键：它绕开了 fMRI 的间接性，用植入电极给出直接电生理证据。任何技术路线的验证设计都应参照。'
    },
    {
      id: 'STN', abbr: 'STN', zh: '丘脑底核', en: 'Subthalamic nucleus',
      group: 'bg', mni: [11, -13, -6], vol: 125, window: 'temporal',
      effect: '超直接通路的关键节点，帕金森 DBS 的主流靶点。',
      direction: '抑制假设',
      indications: ['帕金森', '强迫症'],
      circuits: ['bg_motor', 'cstc'],
      evidence: [{ t: '由 STN-DBS 外推；LIFU 人体证据处于早期', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '核团 ~125 mm³ 而 500 kHz 焦域 ~100 mm³：看似匹配，但轴向 20 mm 的长轴会同时贯穿黑质与未定带。'
    },
    {
      id: 'NAc', abbr: 'NAc', zh: '伏隔核', en: 'Nucleus accumbens',
      group: 'bg', mni: [9, 10, -8], vol: 550, window: 'frontal',
      effect: '奖赏环路的核心；20 分钟刺激后双侧 NAc 活动被抑制，奖赏网络功能连接改变。',
      direction: '抑制为主',
      indications: ['成瘾', '抑郁', '强迫症'],
      circuits: ['reward', 'cstc'],
      evidence: [
        { t: '单盲假刺激对照 tFUS/fMRI 试点', y: 2024, n: 10, o: '单侧刺激期间双侧 NAc 活动下降，20 min 刺激安全可行', lvl: '人体' },
        { t: '成瘾人群渴求干预系列研究', y: null, n: null, o: '渴求评分下降，样本量普遍偏小', lvl: '早期临床' }
      ],
      caveat: '"单侧刺激→双侧抑制"提示效应经环路传播而非局部化，对靶点特异性宣称是重要限定。'
    },
    {
      id: 'CAU', abbr: 'Caud', zh: '尾状核（头部）', en: 'Caudate head',
      group: 'bg', mni: [12, 14, 6], vol: 3500, window: 'frontal',
      effect: 'CSTC 环路的纹状体输入端，与强迫、习惯形成相关。',
      direction: '双向',
      indications: ['强迫症', '成瘾'],
      circuits: ['cstc'],
      evidence: [{ t: '早期探索性研究', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '体积大，是少数焦域小于结构本身的深部靶点。'
    },
    {
      id: 'PUT', abbr: 'Put', zh: '壳核', en: 'Putamen',
      group: 'bg', mni: [26, 4, 0], vol: 4500, window: 'temporal',
      effect: '运动环路的纹状体节点。',
      direction: '双向',
      indications: ['帕金森'],
      circuits: ['bg_motor'],
      evidence: [{ t: '早期探索性研究', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '颞窗入路声程仅约 30–35 mm，是深部结构中最易达到的一个。'
    },
    {
      id: 'SN', abbr: 'SNc', zh: '黑质致密部', en: 'Substantia nigra pars compacta',
      group: 'bg', mni: [9, -16, -12], vol: 250, window: 'temporal',
      effect: '多巴胺能起源核团之一，投射至纹状体。',
      direction: '未确立',
      indications: ['帕金森'],
      circuits: ['bg_motor', 'reward'],
      evidence: [{ t: '人体直接证据缺乏', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '与 STN 相距约 8 mm，常规参数不可分离；对帕金森而言这两个核团方向相反，是关键风险。'
    },
    {
      id: 'ZI', abbr: 'ZI', zh: '未定带', en: 'Zona incerta',
      group: 'bg', mni: [11, -12, -2], vol: 300, window: 'temporal',
      effect: '感觉门控与运动整合的交汇结构，近年 DBS 关注度上升。',
      direction: '未确立',
      indications: ['震颤', '疼痛', '失眠'],
      circuits: ['bg_motor', 'sleep'],
      evidence: [{ t: '尚无人体 LIFU 证据', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '几乎必然被 STN/VIM 靶向时的焦域连带覆盖——在解释结果时应视为共激活项。'
    },
    {
      id: 'CLA', abbr: 'Cla', zh: '屏状核', en: 'Claustrum',
      group: 'bg', mni: [32, 2, 2], vol: 800, window: 'temporal',
      effect: '与意识整合假说相关的薄片状结构。',
      direction: '未确立',
      indications: ['意识障碍'],
      circuits: ['aras'],
      evidence: [{ t: '理论兴趣为主', y: null, n: null, o: '无人体 LIFU 证据', lvl: '假设' }],
      caveat: '厚度仅 1–2 mm，任何现有频率的焦域都无法与岛叶、壳核分离。'
    },

    /* ---------- 边缘系统 ---------- */
    {
      id: 'AMY', abbr: 'BLA', zh: '杏仁核（基底外侧核）', en: 'Amygdala (basolateral)',
      group: 'limbic', mni: [23, -4, -20], vol: 800, window: 'temporal',
      effect: '威胁加工与情绪唤起的核心；重复刺激方案在情绪、焦虑与创伤相关障碍中显示症状改善。',
      direction: '抑制为主',
      indications: ['焦虑', 'PTSD', '抑郁'],
      circuits: ['fear', 'salience'],
      evidence: [
        { t: '双盲假刺激对照靶点接合研究 + 单臂临床试验', y: 2025, n: 47, o: '靶点接合确认后 3 周共 15 次治疗，情绪与焦虑症状改善', lvl: '人体（II 期规模）' },
        { t: 'Kuhn 等：杏仁核 tFUS 的灌注与连接改变', y: 2023, n: 16, o: '靶区灌注选择性升高', lvl: '人体' }
      ],
      caveat: '目前最接近产品化的精神科靶点。颞窗正对、声程约 40 mm，工程可达性好。'
    },
    {
      id: 'HPC', abbr: 'HPC', zh: '海马（头部）', en: 'Hippocampus',
      group: 'limbic', mni: [26, -18, -18], vol: 3700, window: 'temporal',
      effect: '记忆编码与巩固；亦为颞叶癫痫的致痫灶所在。',
      direction: '双向',
      indications: ['记忆', '认知衰退', '癫痫'],
      circuits: ['papez'],
      evidence: [{ t: '内嗅-海马系统 tFUS 灌注研究', y: 2023, n: 16, o: '靶区灌注变化', lvl: '人体' }],
      caveat: '长轴 40 mm 以上，前中后段功能不同，"刺激海马"须指明亚段。'
    },
    {
      id: 'LHb', abbr: 'LHb', zh: '外侧缰核', en: 'Lateral habenula',
      group: 'limbic', mni: [4, -24, 4], vol: 15, window: 'vertex',
      effect: '负性预期编码的枢纽，抑郁与快感缺失的机制核心。',
      direction: '抑制假设',
      indications: ['抑郁'],
      circuits: ['habenula', 'reward'],
      evidence: [{ t: '动物证据充分，人体 LIFU 证据缺乏', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '核团仅约 15 mm³。500 kHz 焦域 ~100 mm³ 是其 7 倍，且必然覆盖第三脑室与内侧丘脑——这是选择性宣称最脆弱的靶点之一。'
    },
    {
      id: 'VTA', abbr: 'VTA', zh: '腹侧被盖区', en: 'Ventral tegmental area',
      group: 'limbic', mni: [4, -16, -12], vol: 50, window: 'temporal',
      effect: '中脑多巴胺能起源，奖赏与动机性觉醒的源头。',
      direction: '未确立',
      indications: ['成瘾', '抑郁'],
      circuits: ['reward', 'aras'],
      evidence: [{ t: '人体直接证据缺乏', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '位于中线深部，双侧结构间距小；经颞窗需穿过对侧脑组织，声程 >70 mm。'
    },

    /* ---------- 脑干与神经调质核团 ---------- */
    {
      id: 'PAG', abbr: 'PAG', zh: '导水管周围灰质', en: 'Periaqueductal gray',
      group: 'stem', mni: [3, -30, -9], vol: 450, window: 'vertex',
      effect: '下行痛觉调制系统的核心开关，内源性阿片镇痛的中枢节点。',
      direction: '兴奋假设（镇痛）',
      indications: ['疼痛'],
      circuits: ['pain_desc'],
      evidence: [{ t: '动物证据充分；人体 LIFU 直接证据早期', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '深度 65–80 mm，紧邻中脑导水管与动眼神经核；安全边界窄，是疼痛适应症中风险最高的靶点。'
    },
    {
      id: 'LC', abbr: 'LC', zh: '蓝斑', en: 'Locus coeruleus',
      group: 'stem', mni: [5, -36, -22], vol: 3, window: 'occipital',
      effect: '去甲肾上腺素能唯一主要来源，控制觉醒、注意与应激反应。',
      direction: '未确立',
      indications: ['失眠', 'PTSD', '表现增强'],
      circuits: ['aras', 'sleep'],
      evidence: [{ t: '人体无直接 LIFU 证据', y: null, n: null, o: '待验证', lvl: '假设' }],
      caveat: '体积仅约 3 mm³（长 15 mm、径 0.5 mm 的细柱）。焦域是其 30 倍以上，"靶向蓝斑"在物理上只能表述为"靶向脑桥被盖背侧区"。'
    },
    {
      id: 'DRN', abbr: 'DRN', zh: '中缝背核', en: 'Dorsal raphe nucleus',
      group: 'stem', mni: [1, -29, -17], vol: 40, window: 'occipital',
      effect: '5-HT 能主要来源，与情绪、睡眠-觉醒状态相关。',
      direction: '未确立',
      indications: ['抑郁', '失眠'],
      circuits: ['sleep', 'aras'],
      evidence: [{ t: '人体无直接 LIFU 证据', y: null, n: null, o: '待验证', lvl: '假设' }],
      caveat: '与 PAG 紧邻且部分重叠，二者不可分离。'
    },
    {
      id: 'PPN', abbr: 'PPN', zh: '脚桥核', en: 'Pedunculopontine nucleus',
      group: 'stem', mni: [7, -30, -18], vol: 40, window: 'occipital',
      effect: '胆碱能觉醒与步态调控，帕金森步态冻结的 DBS 靶点。',
      direction: '未确立',
      indications: ['帕金森', '意识障碍'],
      circuits: ['aras', 'bg_motor'],
      evidence: [{ t: '由 PPN-DBS 外推', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '边界在活体影像上难以勾画，定位依赖图谱配准，配准误差与核团尺寸同量级。'
    },
    {
      id: 'SC', abbr: 'SC', zh: '上丘', en: 'Superior colliculus',
      group: 'stem', mni: [5, -32, -4], vol: 300, window: 'occipital',
      effect: '定向注意与眼动；灵长类离线刺激研究的经典靶点。',
      direction: '离线抑制',
      indications: ['靶点验证'],
      circuits: ['visual', 'aras'],
      evidence: [{ t: 'Verhagen 等（猕猴）：SC 与 ACC 离线效应', y: 2019, n: null, o: '效应持续 >1h，具靶点特异性', lvl: '灵长类' }],
      caveat: '这项研究奠定了"离线 TUS"范式，人体协议大多由此外推。'
    },
    {
      id: 'NTS', abbr: 'NTS', zh: '孤束核（迷走背核复合体）', en: 'Nucleus tractus solitarius',
      group: 'stem', mni: [4, -42, -48], vol: 20, window: 'occipital',
      effect: '内脏感觉入口，非侵入迷走通路调控的中枢对应节点。',
      direction: '未确立',
      indications: ['自主神经'],
      circuits: ['autonomic'],
      evidence: [{ t: '与经皮迷走刺激的中枢机制研究相关', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '位于延髓，经枕下入路声程长、骨性遮挡重；工程可行性存疑。'
    },

    /* ---------- 下丘脑与基底前脑 ---------- */
    {
      id: 'POA', abbr: 'POA', zh: '视前区（VLPO 所在）', en: 'Preoptic area / VLPO',
      group: 'hypo', mni: [5, 2, -10], vol: 0.2, window: 'temporal',
      effect: 'flip-flop 睡眠开关的"睡眠侧"，GABA/甘丙肽能神经元抑制上行觉醒系统。',
      direction: '方向不确定（细胞类型异质）',
      indications: ['失眠'],
      circuits: ['sleep'],
      evidence: [{ t: '人体无选择性靶向证据；获益更可能来自广泛睡眠网络调制', y: null, n: null, o: '待验证', lvl: '假设' }],
      caveat: '功能核团（VLPO 人类同源体，单侧 0.1–0.2 mm³，等效直径 <1 mm）与焦域相差 2–3 个数量级。焦域必然同时覆盖 MnPO、SCN、视上核、BNST；其中谷氨酸能亚群激活反而致觉醒。此处的"靶向"只能是区域性的。'
    },
    {
      id: 'LH', abbr: 'LH', zh: '外侧下丘脑', en: 'Lateral hypothalamus',
      group: 'hypo', mni: [8, -4, -12], vol: 400, window: 'temporal',
      effect: 'Orexin 能神经元所在，状态稳定器而非开关；亦涉食欲调节。',
      direction: '未确立',
      indications: ['失眠'],
      circuits: ['sleep', 'autonomic'],
      evidence: [{ t: '人体无直接 LIFU 证据', y: null, n: null, o: '待验证', lvl: '假设' }],
      caveat: '下丘脑单侧总体积约 415 mm³，功能亚区在活体 MRI 上仅能分割为数个粗单元。'
    },
    {
      id: 'NBM', abbr: 'NBM', zh: 'Meynert 基底核', en: 'Nucleus basalis of Meynert',
      group: 'hypo', mni: [16, -1, -10], vol: 90, window: 'temporal',
      effect: '皮层胆碱能投射的主要来源，认知衰退干预的机制靶点。',
      direction: '兴奋假设',
      indications: ['认知衰退', '记忆'],
      circuits: ['cholinergic'],
      evidence: [{ t: '由 NBM-DBS 外推；与 BBB 开放递送路线可组合', y: null, n: null, o: '待验证', lvl: '外推' }],
      caveat: '形态为弥散细胞带而非致密核团，配准与靶向定义本身存在争议。'
    },

    /* ---------- 小脑 ---------- */
    {
      id: 'DN', abbr: 'DN', zh: '小脑齿状核', en: 'Dentate nucleus',
      group: 'cbm', mni: [16, -56, -36], vol: 800, window: 'occipital',
      effect: '小脑-丘脑-皮层通路的输出端，震颤环路的上游。',
      direction: '抑制为主',
      indications: ['震颤', '卒中康复'],
      circuits: ['drtt'],
      evidence: [{ t: '小脑 tFUS 探索性研究', y: null, n: null, o: '早期', lvl: '早期' }],
      caveat: '经枕下入路可避开厚颅骨，是少数骨窗条件较好的深部靶点。'
    },
    {
      id: 'CRUS', abbr: 'Crus I/II', zh: '小脑外侧半球 Crus I/II', en: 'Cerebellar Crus I/II',
      group: 'cbm', mni: [32, -70, -40], vol: 12000, window: 'occipital',
      effect: '小脑的认知-情绪投射区，与前额叶功能连接。',
      direction: '双向',
      indications: ['认知衰退', '卒中康复'],
      circuits: ['drtt', 'dmn'],
      evidence: [{ t: '小脑非侵入刺激文献（多为 TMS/tDCS）', y: null, n: null, o: 'LIFU 早期', lvl: '外推' }],
      caveat: '浅表且骨窗薄，适合作为低风险的首个小脑靶点。'
    }
  ],

  /* =====================================================================
   * 环路：nodes 为靶点 id 或外部节点，edges 描述投射与递质
   * pos 为 2D 示意图中的布局坐标 (0–100)
   * ===================================================================== */
  circuits: [
    {
      id: 'reward', zh: '中脑边缘奖赏环路', en: 'Mesolimbic reward',
      thesis: '成瘾与快感缺失的共同底层。VTA 多巴胺能投射至 NAc，NAc 经腹侧苍白球回投丘脑再至前额叶，前额叶下行谷氨酸能投射构成自上而下的控制。渴求的行为学表现，是这条环路增益与前额叶控制力之间的失衡。',
      indications: ['成瘾', '抑郁'],
      entry: ['NAc', 'AI', 'dACC'],
      nodes: [
        { id: 'VTA', pos: [50, 88] }, { id: 'NAc', pos: [28, 55] },
        { id: 'vmPFC', zh: '腹内侧前额叶', pos: [20, 18] },
        { id: 'AMY', pos: [72, 66] }, { id: 'dACC', pos: [55, 20] },
        { id: 'AI', pos: [80, 40] }, { id: 'LHb', pos: [72, 92] }
      ],
      edges: [
        ['VTA', 'NAc', 'da'], ['VTA', 'vmPFC', 'da'], ['NAc', 'VTA', 'gaba'],
        ['vmPFC', 'NAc', 'glu'], ['AMY', 'NAc', 'glu'], ['dACC', 'NAc', 'glu'],
        ['AI', 'dACC', 'glu'], ['AI', 'NAc', 'glu'], ['LHb', 'VTA', 'gaba']
      ]
    },
    {
      id: 'cstc', zh: '皮层–纹状体–丘脑–皮层环路', en: 'Cortico-striato-thalamo-cortical',
      thesis: '强迫、成瘾与习惯行为共享的闭合回路。皮层兴奋性输入经纹状体、苍白球、丘脑回到皮层，形成正反馈。干预点可以在皮层端（dACC）、纹状体端（NAc/尾状核）或丘脑端，三处的效应方向并不等价。',
      indications: ['强迫症', '成瘾'],
      entry: ['dACC', 'NAc', 'CAU', 'STN'],
      nodes: [
        { id: 'dACC', pos: [22, 15] }, { id: 'CAU', pos: [22, 45] },
        { id: 'NAc', pos: [50, 55] }, { id: 'GPi', pos: [50, 78] },
        { id: 'THA', pos: [78, 50] }, { id: 'STN', pos: [78, 82] }
      ],
      edges: [
        ['dACC', 'CAU', 'glu'], ['CAU', 'GPi', 'gaba'], ['NAc', 'GPi', 'gaba'],
        ['GPi', 'THA', 'gaba'], ['THA', 'dACC', 'glu'], ['dACC', 'STN', 'glu'],
        ['STN', 'GPi', 'glu'], ['dACC', 'NAc', 'glu']
      ]
    },
    {
      id: 'bg_motor', zh: '基底节运动通路（直接/间接/超直接）', en: 'Basal ganglia motor loops',
      thesis: '直接通路去抑制丘脑、易化运动；间接通路经 STN 增强 GPi 输出、抑制运动；超直接通路由皮层直达 STN，是最快的"刹车"。帕金森的病理是间接通路过度活跃，因此抑制 STN 或 GPi 均可改善症状——但同一焦域若连带覆盖黑质，效应方向相反。',
      indications: ['帕金森', '震颤', '肌张力障碍'],
      entry: ['GPi', 'STN', 'PUT'],
      nodes: [
        { id: 'M1', pos: [20, 12] }, { id: 'PUT', pos: [20, 45] },
        { id: 'GPe', zh: '苍白球外侧部', pos: [48, 62] }, { id: 'STN', pos: [76, 62] },
        { id: 'GPi', pos: [48, 85] }, { id: 'THA', pos: [78, 28] },
        { id: 'SN', pos: [20, 82] }
      ],
      edges: [
        ['M1', 'PUT', 'glu'], ['M1', 'STN', 'glu'], ['PUT', 'GPi', 'gaba'],
        ['PUT', 'GPe', 'gaba'], ['GPe', 'STN', 'gaba'], ['STN', 'GPi', 'glu'],
        ['GPi', 'THA', 'gaba'], ['THA', 'M1', 'glu'], ['SN', 'PUT', 'da']
      ]
    },
    {
      id: 'aras', zh: '上行网状激活系统', en: 'Ascending reticular activating system',
      thesis: '意识水平的物理基础。脑干多个递质核团经丘脑板内核与基底前脑两条通路上行，维持皮层去同步。意识障碍促醒的思路是给这条通路补充增益，丘脑板内核是唯一在无创深度内、且解剖上收敛的节点。',
      indications: ['意识障碍'],
      entry: ['CL', 'THA'],
      nodes: [
        { id: 'LC', pos: [18, 85] }, { id: 'DRN', pos: [40, 90] },
        { id: 'PPN', pos: [62, 85] }, { id: 'VTA', pos: [82, 88] },
        { id: 'CL', pos: [45, 50] }, { id: 'NBM', pos: [18, 50] },
        { id: 'ctx', zh: '广泛皮层', pos: [45, 14] }
      ],
      edges: [
        ['LC', 'CL', 'na'], ['DRN', 'CL', 'ht'], ['PPN', 'CL', 'ach'],
        ['VTA', 'CL', 'da'], ['CL', 'ctx', 'glu'], ['NBM', 'ctx', 'ach'],
        ['LC', 'ctx', 'na'], ['PPN', 'NBM', 'ach']
      ]
    },
    {
      id: 'sleep', zh: '睡眠–觉醒 flip-flop', en: 'Sleep–wake flip-flop',
      thesis: '视前区促眠群与脑干促醒群互相抑制，构成双稳态开关；Orexin 不是开关而是稳定器，缺失导致状态边界失稳。超声干预的困难在于：焦域同时覆盖促眠与促醒群，净效应由参数决定的募集比例给出，方向并非先验确定。',
      indications: ['失眠'],
      entry: ['POA', 'LH'],
      nodes: [
        { id: 'POA', pos: [25, 30] }, { id: 'LH', pos: [72, 30] },
        { id: 'TMN', zh: '结节乳头体核', pos: [78, 60] },
        { id: 'LC', pos: [55, 82] }, { id: 'DRN', pos: [28, 82] },
        { id: 'PPN', pos: [82, 86] }
      ],
      edges: [
        ['POA', 'TMN', 'gaba'], ['POA', 'LC', 'gaba'], ['POA', 'DRN', 'gaba'],
        ['TMN', 'POA', 'mix'], ['LC', 'POA', 'na'], ['LH', 'TMN', 'ox'],
        ['LH', 'LC', 'ox'], ['LH', 'PPN', 'ox']
      ]
    },
    {
      id: 'pain_desc', zh: '下行痛觉调制系统', en: 'Descending pain modulation',
      thesis: '疼痛不是单向上行的。前扣带与岛叶经杏仁核下行至 PAG，PAG 再经延髓头端腹内侧区调节脊髓背角的门控增益。慢性疼痛的中枢机制之一是这条下行抑制的失效——因此干预点既可以在皮层端，也可以在 PAG。',
      indications: ['疼痛'],
      entry: ['AI', 'dACC', 'PAG', 'THA'],
      nodes: [
        { id: 'dACC', pos: [25, 15] }, { id: 'AI', pos: [62, 15] },
        { id: 'AMY', pos: [78, 42] }, { id: 'PAG', pos: [45, 58] },
        { id: 'RVM', zh: '延髓头端腹内侧区', pos: [45, 82] },
        { id: 'THA', pos: [18, 45] }, { id: 'S1', pos: [18, 78] }
      ],
      edges: [
        ['dACC', 'PAG', 'glu'], ['AI', 'AMY', 'glu'], ['AMY', 'PAG', 'glu'],
        ['PAG', 'RVM', 'glu'], ['RVM', 'S1', 'mix'], ['THA', 'S1', 'glu'],
        ['THA', 'AI', 'glu'], ['PAG', 'THA', 'mix']
      ]
    },
    {
      id: 'fear', zh: '恐惧习得与消退环路', en: 'Fear acquisition / extinction',
      thesis: 'PTSD 与焦虑的机制核心是消退失败：腹内侧前额叶经中间细胞团对基底外侧杏仁核的抑制不足，杏仁核中央核输出持续驱动自主与行为反应。抑制杏仁核，或增强前额叶控制，是两条方向相反但目标一致的干预。',
      indications: ['PTSD', '焦虑'],
      entry: ['AMY', 'dlPFC', 'AI'],
      nodes: [
        { id: 'vmPFC', zh: '腹内侧前额叶', pos: [20, 20] },
        { id: 'AMY', pos: [52, 48] },
        { id: 'CeA', zh: '杏仁核中央核', pos: [80, 48] },
        { id: 'HPC', pos: [20, 62] }, { id: 'PAG', pos: [80, 82] },
        { id: 'AI', pos: [52, 15] }
      ],
      edges: [
        ['vmPFC', 'AMY', 'gaba'], ['HPC', 'AMY', 'glu'], ['AMY', 'CeA', 'glu'],
        ['CeA', 'PAG', 'gaba'], ['AI', 'AMY', 'glu'], ['AMY', 'vmPFC', 'glu']
      ]
    },
    {
      id: 'papez', zh: 'Papez 记忆环路', en: 'Papez circuit',
      thesis: '内嗅皮层→海马→穹窿→乳头体→丘脑前核→扣带回→内嗅皮层的闭环，是情景记忆与部分癫痫扩散的解剖基础。ANT 是这条环路上唯一有获批 DBS 适应症的节点。',
      indications: ['记忆', '认知衰退', '癫痫'],
      entry: ['ANT', 'HPC', 'ErC'],
      nodes: [
        { id: 'ErC', pos: [22, 30] }, { id: 'HPC', pos: [50, 30] },
        { id: 'MB', zh: '乳头体', pos: [78, 52] }, { id: 'ANT', pos: [78, 78] },
        { id: 'CING', zh: '扣带回', pos: [30, 78] }
      ],
      edges: [
        ['ErC', 'HPC', 'glu'], ['HPC', 'MB', 'glu'], ['MB', 'ANT', 'glu'],
        ['ANT', 'CING', 'glu'], ['CING', 'ErC', 'glu']
      ]
    },
    {
      id: 'drtt', zh: '小脑–丘脑–皮层通路', en: 'Dentato-rubro-thalamic tract',
      thesis: '震颤的产生依赖这条通路的病理性振荡。齿状核经红核、丘脑腹中间核到运动皮层；MRgFUS 丘脑切开术切断的正是它的丘脑端。LIFU 的机会在于以可逆方式打断同一振荡。',
      indications: ['震颤', '卒中康复'],
      entry: ['VIM', 'DN', 'CRUS'],
      nodes: [
        { id: 'DN', pos: [22, 78] }, { id: 'RN', zh: '红核', pos: [50, 60] },
        { id: 'VIM', pos: [72, 40] }, { id: 'M1', pos: [50, 14] },
        { id: 'CRUS', pos: [22, 40] }
      ],
      edges: [
        ['DN', 'RN', 'glu'], ['RN', 'VIM', 'glu'], ['VIM', 'M1', 'glu'],
        ['M1', 'CRUS', 'glu'], ['CRUS', 'DN', 'gaba']
      ]
    },
    {
      id: 'salience', zh: '突显网络', en: 'Salience network',
      thesis: '前岛叶与背侧前扣带构成的双节点网络，负责在默认网络与中央执行网络之间切换。疼痛、焦虑、成瘾渴求都表现为这个切换机制的偏置。它也是 LIFU 在皮层端最现实的抓手。',
      indications: ['疼痛', '焦虑', '成瘾'],
      entry: ['AI', 'dACC'],
      nodes: [
        { id: 'AI', pos: [25, 40] }, { id: 'dACC', pos: [60, 20] },
        { id: 'AMY', pos: [25, 78] }, { id: 'THA', pos: [60, 62] },
        { id: 'DMNh', zh: '默认网络', pos: [88, 40] },
        { id: 'CENh', zh: '中央执行网络', pos: [88, 78] }
      ],
      edges: [
        ['AI', 'dACC', 'glu'], ['dACC', 'AI', 'glu'], ['AI', 'AMY', 'glu'],
        ['THA', 'AI', 'glu'], ['dACC', 'DMNh', 'mix'], ['dACC', 'CENh', 'mix']
      ]
    },
    {
      id: 'dmn', zh: '默认网络', en: 'Default mode network',
      thesis: '内侧前额叶与后扣带/楔前叶的耦合，与自我参照加工、反刍思维、以及意识的内容维度相关。离线 TUS 在后扣带引起的 GABA 升高，是目前少数有神经化学层面读出的人体证据。',
      indications: ['抑郁', '意识障碍'],
      entry: ['PCC', 'dlPFC'],
      nodes: [
        { id: 'PCC', pos: [70, 30] },
        { id: 'vmPFC', zh: '内侧前额叶', pos: [22, 30] },
        { id: 'ANG', zh: '角回', pos: [70, 75] },
        { id: 'HPC', pos: [22, 75] }, { id: 'MD', pos: [46, 52] }
      ],
      edges: [
        ['vmPFC', 'PCC', 'glu'], ['PCC', 'ANG', 'glu'], ['PCC', 'HPC', 'glu'],
        ['MD', 'vmPFC', 'glu'], ['ANG', 'vmPFC', 'glu']
      ]
    },
    {
      id: 'habenula', zh: '缰核–单胺环路', en: 'Habenula – monoamine circuit',
      thesis: '外侧缰核编码负性预期误差，经中脑喙内侧被盖核抑制 VTA 多巴胺能与中缝 5-HT 能输出。抑郁的"负性偏置"在此有明确的解剖对应。问题是缰核只有约 15 mm³。',
      indications: ['抑郁'],
      entry: ['LHb'],
      nodes: [
        { id: 'LHb', pos: [30, 25] }, { id: 'RMTg', zh: '喙内侧被盖核', pos: [62, 50] },
        { id: 'VTA', pos: [40, 80] }, { id: 'DRN', pos: [82, 80] },
        { id: 'NAc', pos: [12, 62] }
      ],
      edges: [
        ['LHb', 'RMTg', 'glu'], ['RMTg', 'VTA', 'gaba'], ['RMTg', 'DRN', 'gaba'],
        ['VTA', 'NAc', 'da'], ['NAc', 'LHb', 'mix']
      ]
    },
    {
      id: 'cholinergic', zh: '基底前脑胆碱能投射', en: 'Basal forebrain cholinergic system',
      thesis: 'Meynert 基底核向广泛皮层提供胆碱能输入，其退变是阿尔茨海默病认知症状的机制基础之一。这条通路与 BBB 开放递送路线可以组合：调控提供功能改善，开放提供药物递送。',
      indications: ['认知衰退', '记忆'],
      entry: ['NBM'],
      nodes: [
        { id: 'NBM', pos: [28, 62] }, { id: 'ctx', zh: '广泛新皮层', pos: [62, 22] },
        { id: 'HPC', pos: [80, 62] }, { id: 'AMY', pos: [28, 22] }
      ],
      edges: [
        ['NBM', 'ctx', 'ach'], ['NBM', 'HPC', 'ach'], ['NBM', 'AMY', 'ach'],
        ['AMY', 'NBM', 'glu']
      ]
    },
    {
      id: 'visual', zh: '视觉通路（靶点验证范式）', en: 'Visual pathway',
      thesis: '这条通路本身不是治疗靶点，而是最好的验证工具：LGN 刺激的效应可以在 V1 上被独立读出，对照区无变化即构成靶点特异性的直接证据。任何声称能"精准靶向深部核团"的系统，都应先在这条通路上自证。',
      indications: ['靶点验证'],
      entry: ['LGN'],
      nodes: [
        { id: 'RET', zh: '视网膜', pos: [16, 50] }, { id: 'LGN', pos: [46, 50] },
        { id: 'V1', pos: [78, 50] }, { id: 'SC', pos: [46, 82] }
      ],
      edges: [
        ['RET', 'LGN', 'glu'], ['LGN', 'V1', 'glu'], ['RET', 'SC', 'glu'],
        ['V1', 'LGN', 'glu']
      ]
    },
    {
      id: 'autonomic', zh: '中枢自主神经网络', en: 'Central autonomic network',
      thesis: '岛叶与前扣带经杏仁核、下丘脑下行至脑干自主核团，控制心率变异性、血压与炎症反应。岛叶刺激引起的 HRV 变化，是目前少数可在体表无创读出的靶点接合指标。',
      indications: ['自主神经'],
      entry: ['AI', 'LH', 'NTS'],
      nodes: [
        { id: 'AI', pos: [24, 20] }, { id: 'dACC', pos: [62, 18] },
        { id: 'AMY', pos: [24, 52] }, { id: 'LH', pos: [62, 52] },
        { id: 'PAG', pos: [44, 74] }, { id: 'NTS', pos: [72, 88] }
      ],
      edges: [
        ['AI', 'AMY', 'glu'], ['dACC', 'AMY', 'glu'], ['AMY', 'LH', 'glu'],
        ['LH', 'PAG', 'glu'], ['PAG', 'NTS', 'glu'], ['NTS', 'AI', 'glu']
      ]
    }
  ],

  /* 已发表的人体声参数集：用于参数沙盒的预设，数值取自公开报道，实施前须核对原文 */
  protocols: [
    { id: 'legon14', name: 'Legon 2014 · S1', f: 500, isppa: 23.9, dc: 36, prf: 1000, dur: 0.5,
      target: 'S1', outcome: 'SEP 波幅下降，触觉辨别改善', note: '高占空比却产生抑制——参数-方向的反例' },
    { id: 'monti16', name: 'Monti 2016 · 丘脑 CL', f: 650, isppa: 5.9, dc: 5, prf: 100, dur: 30,
      target: 'CL', outcome: '意识障碍患者行为评分改善（个案）', note: '公开报道的 Isppa 与 Ispta 在不同来源间不自洽（占空比口径不同），实施前须回原文核对' },
    { id: 'verhagen19', name: 'Verhagen 2019 · 离线范式（猕猴）', f: 250, isppa: 24.1, dc: 30, prf: 10, dur: 40,
      target: 'SC', outcome: '离线效应持续 >1h，具靶点特异性', note: '当代离线 TUS 协议的原型' },
    { id: 'tbs', name: 'θ-burst TUS · 通用离线序列', f: 500, isppa: 10, dc: 5, prf: 5, dur: 80,
      target: 'PCC', outcome: 'GABA 升高、连接改变，持续 ≥40 min', note: '5 Hz 簇内高频，模拟 cTBS 结构' },
    { id: 'lgn25', name: '2025 · 256 阵元头盔 LGN', f: 555, isppa: null, dc: null, prf: null, dur: null,
      target: 'LGN', outcome: 'V1 活动下降并持续 ≥40 min，对照区无效应', note: '阵列 + 实时 fMRI + 个体化规划' },
    { id: 'gpi25', name: 'Darmani 2025 · GPi（DBS 电极记录）', f: null, isppa: null, dc: null, prf: null, dur: null,
      target: 'GPi', outcome: '局部场电位改变，效应持续至刺激后 1h', note: '侵入式电极直接验证靶点接合' }
  ],

  safety: {
    src: 'ITRUSST 生物物理安全共识（Brain Stimulation, 2025）',
    items: [
      { k: 'MI / MItc', v: '≤ 1.9', note: '机械效应的非显著风险水平' },
      { k: '峰值温升', v: '≤ 2 °C', note: '或绝对温度 ≤ 39 °C（基线 37 °C）' },
      { k: '热剂量', v: '脑 ≤ 2 CEM43', note: '骨 ≤ 16，皮肤 ≤ 21 CEM43' },
      { k: '适用频段', v: '200–800 kHz', note: 'TUS 典型频段；BBB 开放与造影剂场景不适用本共识' },
      { k: '文献参数口径', v: '多为自由场', note: '在体值须扣除颅骨插入损失，两者可差 5–15 dB' }
    ],
    note: '共识明确表述为"非显著风险水平"而非安全上限；超出不等于不安全，符合也不替代伦理审查与法规要求。'
  }
};
