'use strict';
// ============================================================
//  联动数据模块
//  职责：定义异象联动、职业道契与机制共鸣的全部联动数据及汇总索引
//  依赖（全局）：无——纯数据
//  暴露（全局）：SY, SYNERGIES, CSY, CLASS_SYNERGIES, PSY, SPECIAL_SYNERGIES, ALL_SYNERGIES, SYNERGY_MAP, CLASS_MAP, SPECIAL_MAP
// ============================================================
// ============================================================
//  联动（异象 × 异象）  50 条 · tags 由 SV(tag) 聚合，flag 由 SF/hasSynergy 触发
// ============================================================
const SY = (id, name, requires, desc, tags, flag) => ({ id, name, requires, desc, tags: tags || {}, flag: flag || '' });
const SYNERGIES = [
  SY('time_loop','时间回环',['echo','return'],'折返也会触发回声',{},'time_loop'),
  SY('magnet_burst','磁爆',['magnet','burst'],'反转子弹命中时爆炸',{},'magnet_burst'),
  SY('fragile_bounce','碎墙弹',['fragile','bounce'],'撞碎障碍不消耗反弹次数',{},'fragile_bounce'),
  SY('blood_cycle','血色循环',['bloodpact','vampire'],'血祭改为消耗生命上限（每房间一次）',{},'blood_cycle'),
  SY('phase_smash','穿墙破坏',['phase','fragile'],'穿墙时破坏沿途障碍并产生爆炸',{},'phase_smash'),
  SY('shade_army','残影大军',['chain','parasite'],'击杀额外生成 1 个残影',{allyCnt:1},'shade_army'),
  SY('mega_dash','超长双冲',['double','long'],'冲刺距离额外 +25%',{dashDist:0.25},'mega_dash'),
  SY('slow_burst','缓爆',['delay','burst'],'爆炸范围 +40%',{explodeR:0.4},'slow_burst'),
  SY('frost_quake','冰封地脉',['frost','quake'],'震波冻结命中的敌人',{freeze:0.4},'frost_quake'),
  SY('star_rift','星门回响',['orbit','rift'],'裂隙额外释放星刃',{orbitCnt:2},'star_rift'),
  SY('ember_echo','烬火回声',['scorch','echo'],'回声冲刺也留下灼烧轨迹',{trailBurn:1},'ember_echo'),
  SY('gravity_mine','坍缩奇点',['gravity','mine'],'地雷爆炸前牵引敌人',{pull:20},'gravity_mine'),
  SY('mirror_magnet','镜面磁场',['mirror','magnet'],'护盾破碎时释放一圈弹幕',{},'mirror_magnet'),
  SY('tempo_chain','连斩节拍',['tempo','chain'],'冲刺击杀额外减少 0.12 秒冷却',{cdRefund:0.12},'tempo_chain'),
  SY('echo_chamber','回音室',['echo','blink'],'每层回声提升刃痕伤害',{trailDmg:1},'echo_chamber'),
  SY('void_return','虚实折返',['voidstep','return'],'折返时回复 1 次冲刺充能并延长 0.15 秒无敌',{},'void_return'),
  SY('chrono_tempo','静止节拍',['chrono','tempo'],'冲刺冷却 -10%',{dashCd:-0.1},'chrono_tempo'),
  SY('momentum_surge','奔流',['momentum','surge'],'势能叠加上限 +30%',{momentum:0.3},'momentum_surge'),
  SY('blink_phase','瞬影穿墙',['blink','phase'],'穿墙时刃痕范围 +50%',{trailDmg:1},'blink_phase'),
  SY('reverse_void','逆行虚空',['reverse','voidstep'],'冲刺无敌 +0.15 秒、减伤 +8%',{armor:0.08,dashInvuln:0.1},'reverse_void'),
  SY('fracture_bounce','碎裂弹道',['fracture','bounce'],'撞墙时产生裂纹爆炸',{},'fracture_bounce'),
  SY('nova_tide','潮涌新星',['nova','tide'],'每次冲刺额外释放 4 枚环形弹',{nova:4},'nova_tide'),
  SY('overload_spark','超载火花',['overload','spark'],'友方弹丸命中时产生小爆炸',{bulletBoom:1},'overload_spark'),
  SY('shatter_fragile','碎甲',['shatter','fragile'],'撞碎障碍时震落周围敌人护盾',{shieldBreak:0.5},'shatter_fragile'),
  SY('gambit_fate','命赌',['gambit','fate'],'低血量时豪赌下限提高',{lowHpPct:0.3},'gambit_fate'),
  SY('blood_berserk','血怒',['bloodpact','berserk'],'血祭消耗生命时立即触发狂血',{ragePct:0.3},'blood_berserk'),
  SY('glass_bulwark','琉璃甲',['glass','bulwark'],'1 点生命时获得 35% 减伤',{armor:0.35},'glass_bulwark'),
  SY('vampire_harvest','丰收',['vampire','harvest'],'掉落回血概率 +15%',{dropChance:0.15},'vampire_harvest'),
  SY('siphon_heart','心脉',['siphon','heart'],'汲取同时回复护盾',{hitHeal:0.08},'siphon_heart'),
  SY('lifebloom_fate','枯荣',['lifebloom','fate'],'伤害 +15%，进房额外回复 1HP',{allPct:0.15,roomHeal:1},'lifebloom_fate'),
  SY('frost_ember','冰火同源',['frost','emberTrail'],'冻结结束同时灼烧',{burn:1},'frost_ember'),
  SY('storm_prism','雷棱',['stormcall','prism'],'落雷命中时发射 3 枚折射弹',{},'storm_prism'),
  SY('gravity_vortex','奇点涡旋',['gravity','vortex'],'引力场内伤害 +1',{pull:18},'gravity_vortex'),
  SY('orbit_echoBlade','星剑回鸣',['orbit','echoBlade'],'剑气与星刃穿透 +1',{bulletPierce:1},'orbit_echoBlade'),
  SY('rune_hex','符咒',['rune','hex'],'符阵内敌人易伤 +25%',{vuln:0.25},'rune_hex'),
  SY('magnet_prism2','折光磁场',['magnet','prism2'],'反转子弹数量翻倍',{reflectDmg:1},'magnet_prism2'),
  SY('swarm_parasite','寄生群',['swarm','parasite'],'残影上限 +2 且更持久',{allyPower:0.3},'swarm_parasite'),
  SY('beacon_guardian','守望',['beacon','guardian'],'图腾存在时每 3 次冲刺获得护盾',{},'beacon_guardian'),
  SY('mirrorShade_orbit','镜刃星环',['mirrorShade','orbit'],'复制弹幕额外 +1 枚',{mirrorShot:1},'mirrorShade_orbit'),
  SY('soulbind_tempo','魂拍',['soulbind','tempo'],'冲刺冷却 -15%',{dashCd:-0.15},'soulbind_tempo'),
  SY('focus_mark','会心猎印',['focus','mark'],'暴击率 +10%',{crit:0.1},'focus_mark'),
  SY('rupture_hex','破咒',['rupture','hex'],'易伤效果 +20%',{vuln:0.2},'rupture_hex'),
  SY('sanctuary_mirror','静界',['sanctuary','mirror'],'敌人 ≤2 时每 3 次冲刺获得 1 层护盾',{},'sanctuary_mirror'),
  SY('sanctuary2_heart','归元脉动',['sanctuary2','heart'],'每房间回复次数 +1',{roomHeal:1},'sanctuary2_heart'),
  SY('echoWall_bounce','回响壁',['echoWall','bounce'],'撞墙时额外返还 0.1 秒冷却',{},'echoWall_bounce'),
  SY('chain_double','连环',['chain','double'],'链冲返还时额外 +1 充能',{dashCharges:1},'chain_double'),
  SY('quake_fracture','地裂',['quake','fracture'],'所有爆炸与震波范围 +30%',{explodeR:0.3},'quake_fracture'),
  SY('rift_nova','裂界新星',['rift','nova'],'裂隙爆发同时释放 4 枚弹与 4 枚环形弹',{},'rift_nova'),
  SY('mine_tide','潮汐雷阵',['mine','tide'],'地雷引信缩短 0.5 秒、伤害 +1',{mineDmg:1},'mine_tide'),
  SY('scorch_nova','烬爆',['scorch','nova'],'终点灼烧伤害与范围提升',{burn:1},'scorch_nova'),
];

// ============================================================
//  职业道契（职业 × 异象） 7 × 4 = 28 条
//  ct: 职业专属标签，由 CS(tag) 读取
// ============================================================
const CSY = (id, cls, req, name, desc, tags, ct) => ({ id, cls, req, name, desc, tags: tags || {}, ct: ct || {} });
const CLASS_SYNERGIES = [
  CSY('d_sword_echo','xiuxian','echo','万剑归宗','每次回声额外释放剑气',{},{swordCnt:1}),
  CSY('d_sword_double','xiuxian','double','御剑术','剑气数量 +1',{},{swordCnt:1}),
  CSY('d_sword_focus','xiuxian','focus','剑心通明','暴击率 +15%',{crit:0.15},{}),
  CSY('d_sword_soulbind','xiuxian','soulbind','灵剑引','灵气获取 +50%',{},{spiritGain:0.5}),
  CSY('d_wufu_bounce','wufu','bounce','铁山靠','撞墙反弹时产生震荡',{quake:1},{}),
  CSY('d_wufu_delay','wufu','delay','蓄势','近身震荡伤害 +1',{quake:1},{}),
  CSY('d_wufu_heart','wufu','heart','横练','碰撞反伤 +2',{},{counter:2}),
  CSY('d_wufu_berserk','wufu','berserk','破军','狂血期间移速 +15%',{moveSpeed:0.15},{}),
  CSY('d_gui_parasite','guixiu','parasite','百鬼夜行','残影寿命 +4 秒且伤害 +30%',{allyPower:0.3},{shadeLife:4}),
  CSY('d_gui_vampire','guixiu','vampire','血食','击杀回血概率 +20%',{healKill:0.2},{}),
  CSY('d_gui_mirrorShade','guixiu','mirrorShade','镜中鬼','弹幕变为追踪鬼影弹',{},{ghostShot:1}),
  CSY('d_gui_glass','guixiu','glass','还魂','1 点生命时残影 +1',{allyCnt:1},{}),
  CSY('d_lei_stormcall','leifa','stormcall','天雷引','落雷目标 +2',{bolt:2},{}),
  CSY('d_lei_chrono','leifa','chrono','雷寂','连锁闪电穿透 +1',{},{jump:1}),
  CSY('d_lei_prism','leifa','prism','雷棱折射','连锁闪电穿透 +1',{bulletPierce:1},{}),
  CSY('d_lei_tempo','leifa','tempo','迅雷','击杀返还冷却 +0.1 秒',{cdRefund:0.1},{}),
  CSY('d_ji_beacon','jigong','beacon','机关阵','图腾上限 +2',{},{totemCap:2}),
  CSY('d_ji_mine','jigong','mine','地雷工厂','地雷伤害 +1',{mineDmg:1},{}),
  CSY('d_ji_swarm','jigong','swarm','齿虫','齿轮飞刃数量 +1',{},{gearCnt:1}),
  CSY('d_ji_overload','jigong','overload','超频','超载冲刺时飞刃伤害 +20%',{bulletPct:0.2},{}),
  CSY('d_fu_rune','fushi','rune','符阵宗师','符阵范围与伤害提升',{explodeR:0.2},{runePower:1}),
  CSY('d_fu_hex','fushi','hex','镇魂符','易伤效果 +25%',{vuln:0.25},{}),
  CSY('d_fu_frost','fushi','frost','冰符','冻结时长 +0.5 秒',{freeze:0.5},{}),
  CSY('d_fu_magnet','fushi','magnet','转符','反转子弹伤害 +1',{reflectDmg:1},{}),
  CSY('d_ying_blink','yingsha','blink','影痕','刃痕伤害 +2',{trailDmg:2},{}),
  CSY('d_ying_voidstep','yingsha','voidstep','无影','冲刺无敌 +0.15 秒',{dashInvuln:0.15},{}),
  CSY('d_ying_crit','yingsha','focus','致命','暴击率 +20%',{crit:0.2},{}),
  CSY('d_ying_swap','yingsha','swap','换位刺','交换后下次冲刺伤害 +40%',{},{backstab:0.4}),
];

// ============================================================
//  机制共鸣（特殊机制 × 异象 / 职业） 12 条
// ============================================================
const PSY = (id, sp, req, name, desc, tags) => ({ id, sp, req, name, desc, tags: tags || {} });
const SPECIAL_SYNERGIES = [
  PSY('m_charge_blood','charge',['bloodpact'],'燃血蓄能','伤害 +15%',{allPct:0.15}),
  PSY('m_charge_glass','charge',['glass'],'一线生机','伤害 +20%',{allPct:0.2}),
  PSY('m_guard_mirror','guard',['mirror'],'重盾','守护盾上限 +1',{shield:1}),
  PSY('m_guard_bulwark','guard',['bulwark'],'铁壁守护','减伤 +10%',{armor:0.1}),
  PSY('m_tank_heart','tank',['heart'],'巨躯','伤害 +10%',{allPct:0.1}),
  PSY('m_ally_parasite','ally',['parasite'],'众志','伤害 +12%',{allPct:0.12}),
  PSY('m_ally_swarm','ally',['swarm'],'虫潮','每个友军提供的输出加成 +0.20',{allyPower:0.2}),
  PSY('m_global_echo','global',['echo'],'万象归一','回声次数 +1',{echoCnt:1}),
  PSY('m_global_chrono','global',['chrono'],'时序主宰','敌弹停滞 +0.3 秒',{bulletFreeze:0.3}),
  PSY('m_frostbite_frost','frostbite',['frost'],'极寒','冻结时长 +0.6 秒',{freeze:0.6}),
  PSY('m_arcanum_prism','arcanum',['prism'],'秘法弹幕','弹丸数量 +2',{bulletCnt:2}),
  PSY('m_echo_weave','weave',['echo'],'织界','伤害 +8%',{allPct:0.08}),
];
const ALL_SYNERGIES = SYNERGIES.concat(CLASS_SYNERGIES, SPECIAL_SYNERGIES);
const SYNERGY_MAP = {}; for (const s of ALL_SYNERGIES) SYNERGY_MAP[s.id] = s;
const CLASS_MAP = SYNERGY_MAP, SPECIAL_MAP = SYNERGY_MAP;
