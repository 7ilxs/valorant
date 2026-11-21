import { AgentConfig, AgentId } from './types';

export const AGENT_IDS: AgentId[] = ["jett","sova","sage","omen","phoenix","reyna","raze","breach","brimstone","cypher","viper","killjoy","skye","yoru","astra","kayo","chamber","neon","fade","harbor","gekko","deadlock","iso","clove","vyse","tejo","waylay","veto","miks","hush","oishi","ube","ito"];

export const AGENTS_DATA: Record<AgentId, AgentConfig> = {
  "jett": {
    "id": "jett",
    "codename": "JETT",
    "nameJa": "ジェット",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#38bdf8",
    "iconUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/fullportrait.png",
    "tagline": "韓国出身のジェットは、俊敏で捉え難い戦闘スタイルを持ち、他の誰にも真似できないような危険な行動を取ることができる。交戦地帯の周囲を走り回り、敵が何が起こったのか理解するよりも早く切り刻んでしまうのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "jett_c",
        "name": "Cloudburst",
        "nameJa": "クラウドバースト",
        "description": "クラウドを投げる。何らかの表面に当たるか少し時間が経つと、短時間だけ持続するスモークが発生する。「発動長押し」でクロスヘアの方向に誘導できる。",
        "iconUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/grenade/displayicon.png",
        "effect": "smoke",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "jett_q",
        "name": "Updraft",
        "nameJa": "アップドラフト",
        "description": "上に向かって飛び上がる。",
        "iconUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ability1/displayicon.png",
        "effect": "updraft",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "jett_e",
        "name": "Tailwind",
        "nameJa": "テイルウィンド",
        "description": "ダッシュの準備をする。「再発動」で前方か移動している方向にダッシュする。  敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "jett_x",
        "name": "Blade Storm",
        "nameJa": "ブレードストーム",
        "description": "即座に精密な投げナイフ5本が利用可能になり、頭部に直撃させた場合に致命的なダメージを与える。  「発射」で投げる。キルでナイフが補充される。「オルト射撃」で残っているナイフをすべて投げる。この場合、ナイフは補充されない。",
        "iconUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "sova": {
    "id": "sova",
    "codename": "SOVA",
    "nameJa": "ソーヴァ",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#60a5fa",
    "iconUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/fullportrait.png",
    "tagline": "とこしえの冬、ロシアの凍原で生まれたソーヴァは、冷徹かつ確実に敵を追跡、発見し、そして排除する。たとえ逃げようとしても、彼の特別製の弓と恐るべき偵察アビリティーから身を隠すことはできない。",
    "abilities": [
      {
        "key": "C",
        "id": "sova_c",
        "name": "Owl Drone",
        "nameJa": "オウルドローン",
        "description": "破壊可能なオウルドローンを構える。「発射」で操作する。もう一度「発射」でダーツを発射する。このダーツは敵を繰り返し露見状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/grenade/displayicon.png",
        "effect": "recon",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "sova_q",
        "name": "Shock Bolt",
        "nameJa": "ショックボルト",
        "description": "ショックボルトを構える。「発射」でボルトを発射する。何らかの表面に触れると爆発し、範囲内のすべてのエージェントにダメージを与える。「発射長押し」で速度を上げることができる。「オルト射撃」で最大2回バウンド可能にする。",
        "iconUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "sova_e",
        "name": "Recon Bolt",
        "nameJa": "リコンボルト",
        "description": "破壊可能なリコンボルトを構える。「発射」でボルトを発射する。ボルトは範囲内の敵と視界に入った敵を繰り返し露見状態にする。「発射長押し」で速度を上げることができる。「オルト射撃」で最大2回バウンド可能にする。",
        "iconUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ability2/displayicon.png",
        "effect": "recon",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "sova_x",
        "name": "Hunter's Fury",
        "nameJa": "ハンターズフューリー",
        "description": "ハンターズフューリーを構える。「発射」でダメージを与えるゾーンを形成する。最大2回まで追加で発動可能。  命中した敵はソーヴァからは露見状態になる。",
        "iconUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "sage": {
    "id": "sage",
    "codename": "SAGE",
    "nameJa": "セージ",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#2dd4bf",
    "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/fullportrait.png",
    "tagline": "中国の守り手であるセージは、どこにいる時も仲間のために安全地帯を作り出すことができる。激しい攻撃を防ぎ、力尽きた戦友たちを蘇生する彼女は、過酷な戦場に一時の安らぎをもたらす存在なのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "sage_c",
        "name": "Barrier Orb",
        "nameJa": "バリアオーブ",
        "description": "破壊可能なバリアオーブを構える。構えながら「再発動」で壁の方向を転換し、「オルト射撃長押し」で回転する。「発射」で破壊可能な壁が形成され、短い時間をおいて壁が強化される。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "sage_q",
        "name": "Slow Orb",
        "nameJa": "スロウオーブ",
        "description": "スロウオーブを構える。「発射」で投げる。着弾するとゾーンを形成する。ゾーン内ではすべてのエージェントにスロウ状態が付与され、敵がこのゾーンを通ると効果音が流れる。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "sage_e",
        "name": "Healing Orb",
        "nameJa": "ヒーリングオーブ",
        "description": "ヒーリングオーブを構える。ダメージを受けた味方に「発射」で回復を行う。「オルト射撃」で自分に向けて発動する。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/ability2/displayicon.png",
        "effect": "heal",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "sage_x",
        "name": "Resurrection",
        "nameJa": "リザレクション",
        "description": "リザレクションを構える。デスしている味方に「発射」で蘇生を行う。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/ultimate/displayicon.png",
        "effect": "heal",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "omen": {
    "id": "omen",
    "codename": "OMEN",
    "nameJa": "オーメン",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#818cf8",
    "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/fullportrait.png",
    "tagline": "記憶の幻影、オーメンは闇に潜んで敵を狩る。敵の視界を遮り、神出鬼没にテレポートすることで、次の一手を予測しようとする敵を徐々に疑心暗鬼へと誘うのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "omen_c",
        "name": "Shrouded Step",
        "nameJa": "シュラウドステップ",
        "description": "シュラウドステップを構える。「発射」で少しの間詠唱し、指定した地点にテレポートする。",
        "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "omen_q",
        "name": "Paranoia",
        "nameJa": "パラノイア",
        "description": "パラノイアを構える。「発射」で前方に放つ。すべてのエージェントに視界悪化を付与し、聴覚を奪う。",
        "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ability1/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "omen_e",
        "name": "Dark Cover",
        "nameJa": "ダークカヴァー",
        "description": "シャドウビジョンに入る。「再発動」でスモークを発動する。「発射長押し」と「オルト射撃」で距離を調整できる。「リロード」で表示を切り替える。",
        "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "omen_x",
        "name": "From the Shadows",
        "nameJa": "フロム・ザ・シャドウズ",
        "description": "タクティカルマップを開く。「発射」で選択した地点へのテレポートを開始する。テレポート中、オーメンは破壊可能な影としてテレポート先の地点に現れる。「再発動」でキャンセルする。",
        "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ultimate/displayicon.png",
        "effect": "dash",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "phoenix": {
    "id": "phoenix",
    "codename": "PHOENIX",
    "nameJa": "フェニックス",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#fb923c",
    "iconUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/fullportrait.png",
    "tagline": "イギリスからやってきたスター、フェニックスの力は、彼自身の戦闘スタイルによってさらに輝きを増し、戦場を閃光と火炎で燃え上がらせる。彼は援護の有無など気にもせず、単身で戦闘の只中に飛び込んでいくのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "phoenix_c",
        "name": "Blaze",
        "nameJa": "ブレイズ",
        "description": "ブレイズを構える。「発射」で前方に進む視界を防ぐ炎の壁を発生させる。この壁はすべてのエージェントにダメージを与える。「発射長押し」でクロスヘアの方向に誘導できる。",
        "iconUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "phoenix_q",
        "name": "Hot Hands",
        "nameJa": "ホットハンド",
        "description": "ホットハンドを構える。「発射」で投げる。「オルト射撃」で軽く放る。着弾すると炎のゾーンを形成する。ゾーン内ではすべてのエージェントにダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "phoenix_e",
        "name": "Curveball",
        "nameJa": "カーブボール",
        "description": "カーブボールを構える。「発射」で左カーブで投げる。「オルト射撃」で右カーブで投げる。少ししてから爆発し、視線を向けていたエージェント全員にフラッシュ効果を与える。  敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/abilities/ability2/displayicon.png",
        "effect": "flash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "phoenix_x",
        "name": "Run it Back",
        "nameJa": "ラン・イット・バック",
        "description": "現在地にマーカーを設置する。致命的なダメージを受けるかラン・イット・バックの効果が切れると、HPが全回復してマーカーの場所に戻る。また、アーマーもアビリティー発動時の状態に戻る。",
        "iconUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/abilities/ultimate/displayicon.png",
        "effect": "heal",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "reyna": {
    "id": "reyna",
    "codename": "REYNA",
    "nameJa": "レイナ",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#e879f9",
    "iconUrl": "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/fullportrait.png",
    "tagline": "メキシコの中心部で鍛え上げられたレイナは一対一の状況で優位に立ち、敵を倒して命を食らう。その真の能力を開花できるかは、戦いのパフォーマンスによって大きく左右される。",
    "abilities": [
      {
        "key": "C",
        "id": "reyna_c",
        "name": "Leer",
        "nameJa": "リーア",
        "description": "破壊可能なリーアを構える。「発射」で放つ。少ししてから実体化し、視線を向けていたエージェント全員に視界悪化を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/grenade/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "reyna_q",
        "name": "Devour",
        "nameJa": "デバウアー",
        "description": "ソウルオーブを1つ消費し、回復する。超過した回復量はオーバーヒールになる。  アルティメット発動中、デバウアーが自動で発動する。",
        "iconUrl": "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/ability1/displayicon.png",
        "effect": "heal",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "reyna_e",
        "name": "Dismiss",
        "nameJa": "ディスミス",
        "description": "ソウルオーブを1つ消費し、少しの間実体を持たない存在となる。「再発動」で早めにキャンセルする。  アルティメット発動中、不可視状態になる。",
        "iconUrl": "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "reyna_x",
        "name": "Empress",
        "nameJa": "エンプレス",
        "description": "エンプレス状態になる。  エンプレス状態では、バトルスティム、際限のないソウルオーブの消費、永続効果のオーバーヒールを得る。",
        "iconUrl": "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "raze": {
    "id": "raze",
    "codename": "RAZE",
    "nameJa": "レイズ",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#f97316",
    "iconUrl": "https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/fullportrait.png",
    "tagline": "携えたキャノンと持ち前の個性を爆発させるレイズは故郷ブラジルを飛び出した。衝撃力でダメージを与えるスタイルを好む彼女は、「爆発」を惜しみなく使うことで守りを固めている敵を一掃したり、狭い場所をクリアリングすることに長けている。",
    "abilities": [
      {
        "key": "C",
        "id": "raze_c",
        "name": "Boom Bot",
        "nameJa": "ブームボット",
        "description": "破壊可能なブームボットを構える。「発射」で前方に放つ。ブームボットは最初に見つけた敵を追いかけて爆発し、範囲内の敵にダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "raze_q",
        "name": "Blast Pack",
        "nameJa": "ブラストパック",
        "description": "破棄可能なブラストパックを投げる。このブラストパックは地形の表面に張り付き、少しの時間をおいて起爆状態になる。「再発動」で爆発し、範囲内のエージェントや物体を弾き飛ばす。  また、設置後に完全に爆発した場合、ブラストパックは敵にダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/ability1/displayicon.png",
        "effect": "updraft",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "raze_e",
        "name": "Paint Shells",
        "nameJa": "ペイント弾",
        "description": "ペイント弾を構える。「発射」で投げる。「オルト射撃」で軽く放る。少ししてから爆発してダメージを与えると同時に複数の小型爆薬を放出する。小型爆薬も範囲内のすべてのエージェントにダメージを与える。  敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/ability2/displayicon.png",
        "effect": "damage",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "raze_x",
        "name": "Showstopper",
        "nameJa": "ショーストッパー",
        "description": "ショーストッパーを構える。「発射」で射出する。何らかの表面に触れると爆発し、範囲内のすべてのエージェントに大ダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "breach": {
    "id": "breach",
    "codename": "BREACH",
    "nameJa": "ブリーチ",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#f59e0b",
    "iconUrl": "https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/fullportrait.png",
    "tagline": "生体工学を駆使した義肢を操るスウェーデン人のブリーチは、強力な衝撃波を放つことで、敵陣地への突破口を切り開く。敵にダメージや撹乱を与えることで、戦いを有利に進めることが可能だ。",
    "abilities": [
      {
        "key": "C",
        "id": "breach_c",
        "name": "Aftershock",
        "nameJa": "アフターショック",
        "description": "アフターショックを構える。「発射」で壁を貫通する範囲攻撃を発射し、範囲内のすべてのエージェントに繰り返しダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "breach_q",
        "name": "Flashpoint",
        "nameJa": "フラッシュポイント",
        "description": "フラッシュポイントを構える。「発射」で壁を貫通するフラッシュを発射し、爆発時に視線を向けていたすべてのエージェントの視界を奪う。",
        "iconUrl": "https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/ability1/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "breach_e",
        "name": "Fault Line",
        "nameJa": "フォールトライン",
        "description": "フォールトラインを構える。「発射長押し」で効果範囲を伸ばすことができる。ボタンを放すと効果範囲が爆発し、範囲内のすべてのエージェントをスタンさせる。",
        "iconUrl": "https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/ability2/displayicon.png",
        "effect": "damage",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "breach_x",
        "name": "Rolling Thunder",
        "nameJa": "ローリングサンダー",
        "description": "ローリングサンダーを構える。「発射」で衝撃波を前方に放つ。この波はすべてのエージェントをスタンさせ、ノックアップする。",
        "iconUrl": "https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "brimstone": {
    "id": "brimstone",
    "codename": "BRIMSTONE",
    "nameJa": "ブリムストーン",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#fb923c",
    "iconUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/fullportrait.png",
    "tagline": "アメリカ合衆国から参戦したブリムストーンの衛星軌道兵器があれば、部隊は常に優位に立つことができる。離れた場所から確実に支援を送るアビリティーを持つ彼は、現地での指揮にうってつけの存在なのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "brimstone_c",
        "name": "Stim Beacon",
        "nameJa": "スティムビーコン",
        "description": "スティムビーコンを投げる。着弾するとゾーンを形成する。ゾーン内では味方にバトルスティムを付与し、移動速度が増す。",
        "iconUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/abilities/grenade/displayicon.png",
        "effect": "overclock",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "brimstone_q",
        "name": "Incendiary",
        "nameJa": "インセンディアリー",
        "description": "インセンディアリーを構える。「発射」で射出する。着弾するとゾーンを形成する。ゾーン内ではすべてのエージェントにダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "brimstone_e",
        "name": "Sky Smoke",
        "nameJa": "スカイスモーク",
        "description": "タクティカルマップを開く。「発射」でスモークの地点を指定する。「オルト射撃」でスモークを発動する。",
        "iconUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "brimstone_x",
        "name": "Orbital Strike",
        "nameJa": "オービタルストライク",
        "description": "タクティカルマップを開く。「発射」でオービタルストライクを発射し、すべてのエージェントに時間経過で大ダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "cypher": {
    "id": "cypher",
    "codename": "CYPHER",
    "nameJa": "サイファー",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#94a3b8",
    "iconUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/fullportrait.png",
    "tagline": "モロッコの情報屋、サイファーは敵のあらゆる動きを監視する、いわば「一人監視網」である。どんな秘密も安全ではない。どんな企みも見逃されることはない。どんな時もサイファーは見ているのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "cypher_c",
        "name": "Trapwire",
        "nameJa": "トラップワイヤー",
        "description": "破壊可能なトラップワイヤーを構える。「発射」で表面と表面の間にワイヤーを設置する。トラップワイヤーは設置後、透明になる。敵が接触すると発動し、敵を束縛し、少ししてもトラップワイヤーが破壊されていなければ露見状態にする。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/grenade/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "cypher_q",
        "name": "Cyber Cage",
        "nameJa": "サイバーケージ",
        "description": "サイバーケージを投げる。「インタラクト」で中に入った敵の視線を遮り、敵の通過を効果音で知らせる円筒を作り出す。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ability1/displayicon.png",
        "effect": "smoke",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "cypher_e",
        "name": "Spycam",
        "nameJa": "スパイカメラ",
        "description": "破壊可能なスパイカメラを構える。「発射」で設置する。スパイカメラは設置後、透明になる。「再発動」で操作する。「発射」でダーツを放ち、命中した敵を特定する。敵はダーツを取り除いて効果を解除できる。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ability2/displayicon.png",
        "effect": "recon",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "cypher_x",
        "name": "Neural Theft",
        "nameJa": "ニューラルセフト",
        "description": "デスしている敵を対象にして「発動」する。少し時間をおいて、生きている敵を2度瞬間的に特定する。",
        "iconUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ultimate/displayicon.png",
        "effect": "recon",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "viper": {
    "id": "viper",
    "codename": "VIPER",
    "nameJa": "ヴァイパー",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#22c55e",
    "iconUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/fullportrait.png",
    "tagline": "アメリカ合衆国の化学者であるヴァイパーは、危険な化学兵器を駆使して戦況を巧みに操り、敵の視界を妨げることができる。仮にその標的が毒で力尽きなかったとしても、彼女が仕掛ける心理戦の毒牙から逃れることはできないのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "viper_c",
        "name": "Snake Bite",
        "nameJa": "スネークバイト",
        "description": "スネークバイトを構える。「発射」で射出する。着弾するとゾーンを形成する。ゾーン内ではすべてのエージェントに弱体化が付与され、少しダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "viper_q",
        "name": "Poison Cloud",
        "nameJa": "ポイズンクラウド",
        "description": "ポイズンクラウドを構える。「発射」で投げる。「オルト射撃」で軽く放る。「再発動」で燃料を消費して有毒なスモークを発生させる。このスモークは敵を衰弱させる。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ability1/displayicon.png",
        "effect": "smoke",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "viper_e",
        "name": "Toxic Screen",
        "nameJa": "トキシックスクリーン",
        "description": "トキシックスクリーンを構える。「発射」で前方に放ち、ガス発生器を一列に設置する。「再発動」で燃料を消費して有毒な視界を防ぐ壁を発生させる。この壁は敵に衰弱状態を付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "viper_x",
        "name": "Viper's Pit",
        "nameJa": "ヴァイパーズピット",
        "description": "ヴァイパーズピットを構える。「発射」で視界を防ぐ巨大な毒の雲を発生させる。この雲は内部にいる敵に衰弱状態を付与する。  「発動長押し」で雲をキャンセルする。",
        "iconUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "killjoy": {
    "id": "killjoy",
    "codename": "KILLJOY",
    "nameJa": "キルジョイ",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#facc15",
    "iconUrl": "https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/fullportrait.png",
    "tagline": "ドイツ出身の天才キルジョイは発明した兵器を操り、難なく戦場を掌握する。敵の動きを止めるのに武器によるダメージでは不十分なら、彼女のロボットを使ったデバフが敵の迅速な処理に一役買うだろう。",
    "abilities": [
      {
        "key": "C",
        "id": "killjoy_c",
        "name": "Nanoswarm",
        "nameJa": "ナノスワーム",
        "description": "破壊可能なナノスワームを構える。「発射」で投げる。「オルト射撃」で軽く放る。ナノスワームは着弾後、透明になる。「インタラクト」でゾーンを形成する。ゾーンに入ったすべてのエージェントにダメージを与える。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "killjoy_q",
        "name": "ALARMBOT",
        "nameJa": "アラームボット",
        "description": "破壊可能なアラームボットを構える。「発射」で設置する。アラームボットは設置後、透明になる。範囲内の可視状態の敵を検知すると起動する。アラームボットは最初に見つけた敵を追いかけて爆発し、弱体化を付与する。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "killjoy_e",
        "name": "TURRET",
        "nameJa": "タレット",
        "description": "破壊可能なタレットを構える。構えながら「再発動」で方向が反転し、「オルト射撃長押し」で回転する。「発射」で設置する。視界に入った敵を撃つ。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/ability2/displayicon.png",
        "effect": "damage",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "killjoy_x",
        "name": "Lockdown",
        "nameJa": "ロックダウン",
        "description": "破壊可能なロックダウンを構える。「発射」でゾーンの準備をする。少しすると、範囲内の敵を拘束する。",
        "iconUrl": "https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/ultimate/displayicon.png",
        "effect": "slow",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "skye": {
    "id": "skye",
    "codename": "SKYE",
    "nameJa": "スカイ",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#4ade80",
    "iconUrl": "https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/fullportrait.png",
    "tagline": "オーストラリアからやってきたスカイは、獣たちとともに敵陣への道を切り開く。スカイは敵を妨害する創造物を生み出すほか、味方を回復する力を持っている。彼女と行動をともにすることで、チームは最小のリスクで最大の力を発揮することができる。",
    "abilities": [
      {
        "key": "C",
        "id": "skye_c",
        "name": "Regrowth",
        "nameJa": "リグロウス",
        "description": "リグロウスを構える。「発射長押し」で範囲内の味方と視界に入った味方を回復する。回復量には上限がある。  自分自身を回復することはできない。",
        "iconUrl": "https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/grenade/displayicon.png",
        "effect": "heal",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "skye_q",
        "name": "Trailblazer",
        "nameJa": "トレイルブレイザー",
        "description": "破壊可能なトレイルブレイザーを構える。「発射」で操作する。もう一度「発射」でトレイルブレイザーが前方に飛んで爆発し、範囲内のすべてのエージェントをスタンし、直撃した敵にダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/ability1/displayicon.png",
        "effect": "recon",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "skye_e",
        "name": "Guiding Light",
        "nameJa": "ガイディングライト",
        "description": "ガイディングライトを構える。「発射」で前方に放つ。「発射長押し」でクロスヘアの方向に誘導できる。「再発動」で爆発し、視線を向けていたエージェント全員にフラッシュ効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/ability2/displayicon.png",
        "effect": "flash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "skye_x",
        "name": "Seekers",
        "nameJa": "シーカー",
        "description": "破壊可能なシーカーを構える。「発射」でシーカーを最大3つ放つ。最も近くにいる敵3体を追いかけて、着弾すると対象を視界悪化状態とスロウ状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/ultimate/displayicon.png",
        "effect": "recon",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "yoru": {
    "id": "yoru",
    "codename": "YORU",
    "nameJa": "ヨル",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#6366f1",
    "iconUrl": "https://media.valorant-api.com/agents/7f94d92c-4234-0a36-9646-3a87eb8b5c89/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/7f94d92c-4234-0a36-9646-3a87eb8b5c89/fullportrait.png",
    "tagline": "日本出身のヨルは、次元の狭間を渡る能力で敵陣の真っ只中に潜入できる。策略と攻撃性を合わせ持つ彼に狙われた標的は、その姿を認識する前に最期の瞬間を迎えることになる。",
    "abilities": [
      {
        "key": "C",
        "id": "yoru_c",
        "name": "FAKEOUT",
        "nameJa": "フェイクアウト",
        "description": "フェイクアウトを構える。「発射」で破壊可能なヨルの姿をしたデコイを前方に放つ。「オルト射撃」で現在地にマーカーを設置する。「インタラクト」でマーカーをヨルの姿をしたデコイに変化させる。  ヨルの姿をしたデコイは前進し続ける。最初に攻撃してきた敵の方向を向き、視線を向けていたエージェント全員にフラッシュ効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/7f94d92c-4234-0a36-9646-3a87eb8b5c89/abilities/grenade/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "yoru_q",
        "name": "BLINDSIDE",
        "nameJa": "ブラインドサイド",
        "description": "ブラインドサイドを構える。「発射」で投げる。何らかの表面で跳ね返ってから爆発し、視線を向けていたエージェント全員にフラッシュ効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/7f94d92c-4234-0a36-9646-3a87eb8b5c89/abilities/ability1/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "yoru_e",
        "name": "GATECRASH",
        "nameJa": "ゲートクラッシュ",
        "description": "ゲートクラッシュを構える。「発射」で前方に放つ。「オルト射撃」で設置する。「再発動」でゲートの位置にテレポートする。「インタラクト」でフェイクテレポートする。  敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/7f94d92c-4234-0a36-9646-3a87eb8b5c89/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "yoru_x",
        "name": "DIMENSIONAL DRIFT",
        "nameJa": "ディメンショナル\nドリフト",
        "description": "ディメンショナルドリフトを構える。「発射」で不可視の実体を持たない存在となる。この状態では、ゲートクラッシュを使用できる。「再発動」で早めに効果が終了する。",
        "iconUrl": "https://media.valorant-api.com/agents/7f94d92c-4234-0a36-9646-3a87eb8b5c89/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "astra": {
    "id": "astra",
    "codename": "ASTRA",
    "nameJa": "アストラ",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#c084fc",
    "iconUrl": "https://media.valorant-api.com/agents/41fb69c1-4189-7b37-f117-bcaf1e96f1bf/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/41fb69c1-4189-7b37-f117-bcaf1e96f1bf/fullportrait.png",
    "tagline": "ガーナ人エージェントのアストラは、宇宙のエネルギーを駆使して戦場を思いのままに作り変える。アストラルフォームを自在に操り、戦略的な先見性を備えた彼女は、敵のはるか先を行くことができる。",
    "abilities": [
      {
        "key": "C",
        "id": "astra_c",
        "name": "Gravity Well",
        "nameJa": "グラビティウェル",
        "description": "スターを「発動」してゾーンを形成する。ゾーンはすべてのエージェントを中心に向かって引っ張り、爆発してすべてのエージェントに弱体化を付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/41fb69c1-4189-7b37-f117-bcaf1e96f1bf/abilities/grenade/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "astra_q",
        "name": "Nova Pulse",
        "nameJa": "ノヴァパルス",
        "description": "スターを「発動」すると起爆し、命中したすべてのエージェントをスタンさせる。",
        "iconUrl": "https://media.valorant-api.com/agents/41fb69c1-4189-7b37-f117-bcaf1e96f1bf/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "astra_e",
        "name": "Nebula",
        "nameJa": "ネビュラ",
        "description": "スターを「発動」することでスモークに変える。",
        "iconUrl": "https://media.valorant-api.com/agents/41fb69c1-4189-7b37-f117-bcaf1e96f1bf/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "astra_x",
        "name": "Cosmic Divide",
        "nameJa": "コズミックディバイド",
        "description": "アストラルフォームに入る。「オルト射撃」でコズミックディバイドを構える。「発射」で地点と方向を指定し、もう一度「発射」で音声を遮断する破壊できない壁を発生させる。",
        "iconUrl": "https://media.valorant-api.com/agents/41fb69c1-4189-7b37-f117-bcaf1e96f1bf/abilities/ultimate/displayicon.png",
        "effect": "smoke",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "kayo": {
    "id": "kayo",
    "codename": "KAY/O",
    "nameJa": "KAY/O",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#60a5fa",
    "iconUrl": "https://media.valorant-api.com/agents/601dbbe7-43ce-be57-2a40-4abd24953621/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/601dbbe7-43ce-be57-2a40-4abd24953621/fullportrait.png",
    "tagline": "KAY/O はレディアントの制圧を目的として作られた戦闘兵器だ。その力で敵のアビリティーを封じ込め、反撃の機会を奪うことで、味方の絶対的優位を確保することができる。",
    "abilities": [
      {
        "key": "C",
        "id": "kayo_c",
        "name": "FRAG/ment",
        "nameJa": "フラグ/メント",
        "description": "フラグ/メントを構える。「発射」で投げる。「オルト射撃」で軽く放る。着弾時に爆発し、範囲内のすべてのエージェントにダメージを与えるパルスを繰り返し放つ。",
        "iconUrl": "https://media.valorant-api.com/agents/601dbbe7-43ce-be57-2a40-4abd24953621/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "kayo_q",
        "name": "FLASH/drive",
        "nameJa": "フラッシュ/ドライブ",
        "description": "フラッシュ/ドライブを構える。「発射」で投げる。「オルト射撃」で軽く放る。少ししてから爆発し、視線を向けていたエージェント全員にフラッシュ効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/601dbbe7-43ce-be57-2a40-4abd24953621/abilities/ability1/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "kayo_e",
        "name": "ZERO/point",
        "nameJa": "ゼロ/ポイント",
        "description": "破壊可能なゼロ/ポイントを構える。「発射」で投げる。何らかの表面に触れるとパルスを放ち、範囲内の敵を抑制状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/601dbbe7-43ce-be57-2a40-4abd24953621/abilities/ability2/displayicon.png",
        "effect": "recon",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "kayo_x",
        "name": "NULL/cmd",
        "nameJa": "ヌル/コマンド",
        "description": "オーバーロード状態になり、範囲内の敵を抑制状態にするパルスを繰り返し放つ。  オーバーロード状態では、バトルスティムを獲得する。致命的なダメージを受けると、KAY/Oがダウン状態になる。ダウン状態は、再安定化によって復活可能。",
        "iconUrl": "https://media.valorant-api.com/agents/601dbbe7-43ce-be57-2a40-4abd24953621/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "chamber": {
    "id": "chamber",
    "codename": "CHAMBER",
    "nameJa": "チェンバー",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#fbbf24",
    "iconUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/fullportrait.png",
    "tagline": "装いも武器も一流に。フランスの武器デザイナーであるチェンバーは、致命的な精度で敵を撃ち抜く。特製の武器で相手の侵攻を阻み、遠距離から狙い撃て。完璧な策略は、あらゆる戦略を凌駕する。",
    "abilities": [
      {
        "key": "C",
        "id": "chamber_c",
        "name": "Trademark",
        "nameJa": "トレードマーク",
        "description": "破壊可能なトレードマークを構える。「発射」で設置する。範囲内の可視状態の敵を検知すると起動し、範囲内のすべてのエージェントにスロウ状態を付与するゾーンが生成される。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "chamber_q",
        "name": "Headhunter",
        "nameJa": "ヘッドハンター",
        "description": "ヘッドハンターを構える。「発射」で撃つ。「オルト射撃」で照準状態（ADS）に切り替える。",
        "iconUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/abilities/ability1/displayicon.png",
        "effect": "overclock",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "chamber_e",
        "name": "Rendezvous",
        "nameJa": "ランデヴー",
        "description": "破壊可能なランデヴーを構える。「発射」で設置する。範囲内で「再発動」で、設置場所に即座にテレポートする。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "chamber_x",
        "name": "Tour De Force",
        "nameJa": "ツール・ド・フォース",
        "description": "「発動」すると、上半身に銃弾を直撃させた場合に致命的なダメージを与えることが可能なスナイパーライフルが利用可能になる。  「発射」で撃つ。「オルト射撃」で照準状態（ADS）に切り替える。キルすると、すべてのエージェントにスロウ状態を付与するゾーンが生成される。",
        "iconUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "neon": {
    "id": "neon",
    "codename": "NEON",
    "nameJa": "ネオン",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#22d3ee",
    "iconUrl": "https://media.valorant-api.com/agents/bb2a4828-46eb-8cd1-e765-15848195d751/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/bb2a4828-46eb-8cd1-e765-15848195d751/fullportrait.png",
    "tagline": "フィリピン出身のエージェント、ネオンは驚異的なスピードで戦場を突き進み、生体電気を生み出して激しい電撃を解き放つ。彼女はそのスピードで敵の不意をつき、稲妻よりも速く相手を打ち倒す。",
    "abilities": [
      {
        "key": "C",
        "id": "neon_c",
        "name": "Fast Lane",
        "nameJa": "ファストレーン",
        "description": "何らかの表面に当たるまで伸び続ける、視界を防ぐ壁を2つ形成する。",
        "iconUrl": "https://media.valorant-api.com/agents/bb2a4828-46eb-8cd1-e765-15848195d751/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "neon_q",
        "name": "Relay Bolt",
        "nameJa": "リレーボルト",
        "description": "一度だけ跳ね返るボルトを放つ。跳ね返った各表面で爆発し、範囲内のすべてのエージェントをスタンさせる。",
        "iconUrl": "https://media.valorant-api.com/agents/bb2a4828-46eb-8cd1-e765-15848195d751/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "neon_e",
        "name": "High Gear",
        "nameJa": "ハイギア",
        "description": "燃料を消費して移動速度が増す状態になる。「再発動」でキャンセルする。「オルト射撃」で前方か移動している方向にスライディングする。  スライディングは敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/bb2a4828-46eb-8cd1-e765-15848195d751/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "neon_x",
        "name": "Overdrive",
        "nameJa": "オーバードライブ",
        "description": "即座にハイギアが使用可能になり、ハイギアの発動中に精密な電撃ビームを利用可能になる。  「発射」で撃つ。キルで燃料が完全に回復する。",
        "iconUrl": "https://media.valorant-api.com/agents/bb2a4828-46eb-8cd1-e765-15848195d751/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "fade": {
    "id": "fade",
    "codename": "FADE",
    "nameJa": "フェイド",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#a78bfa",
    "iconUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/fullportrait.png",
    "tagline": "トルコ出身の賞金稼ぎのフェイドは、むき出しの悪夢の力を解き放ち、敵の秘密を掴む。恐怖そのものと同調している彼女は、追い詰めたターゲットの心の奥底にある恐怖を掘り起こし、そして闇に葬る。",
    "abilities": [
      {
        "key": "C",
        "id": "fade_c",
        "name": "Prowler",
        "nameJa": "プラウラー",
        "description": "破壊可能なプラウラーを構える。「発射」で前方に放つ。「発射長押し」でクロスヘアの方向に誘導できる。プラウラーは最初に見つけた敵またはテラートレイルを追いかけて、接触した敵に視界悪化効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/abilities/grenade/displayicon.png",
        "effect": "recon",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "fade_q",
        "name": "Seize",
        "nameJa": "シーズ",
        "description": "シーズを構える。「発射」で投げる。「再発動」で早めに落下する。着弾すると、敵の聴覚を奪い、衰弱させ、束縛する。",
        "iconUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "fade_e",
        "name": "Haunt",
        "nameJa": "ホウント",
        "description": "破壊可能なホウントを構える。「発射」で投げる。「再発動」で早めに落下する。着弾すると、範囲内の敵と視界に入った敵をマークして露見状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/abilities/ability2/displayicon.png",
        "effect": "recon",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "fade_x",
        "name": "Nightfall",
        "nameJa": "ナイトフォール",
        "description": "ナイトフォールを構える。「発射」でエネルギーの波を前方に放つ。この波は敵の聴覚を奪い、衰弱させ、マークする。",
        "iconUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/abilities/ultimate/displayicon.png",
        "effect": "flash",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "harbor": {
    "id": "harbor",
    "codename": "HARBOR",
    "nameJa": "ハーバー",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#14b8a6",
    "iconUrl": "https://media.valorant-api.com/agents/95b78ed7-4637-86d9-7e41-71ba8c293152/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/95b78ed7-4637-86d9-7e41-71ba8c293152/fullportrait.png",
    "tagline": "インド沿岸部からやってきたハーバーは、古代のテクノロジーによって水を巧みに操り、戦場に嵐を巻き起こす。ハーバーの繰り出す激流や荒波は、味方を守る盾にも、敵を打ち倒す一撃にもなるだろう。",
    "abilities": [
      {
        "key": "C",
        "id": "harbor_c",
        "name": "Storm Surge",
        "nameJa": "ストームサージ",
        "description": "ストームサージを構える。「発射」で投げる。着弾時に爆発し、すべてのエージェントを視界悪化状態とスロウ状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/95b78ed7-4637-86d9-7e41-71ba8c293152/abilities/grenade/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "harbor_q",
        "name": "High Tide",
        "nameJa": "ハイタイド",
        "description": "ハイタイドを構える。「発射」で前方に進む視界を防ぐ壁を発生させる。壁に当たったエージェントはスロウ状態になる。「発射長押し」でクロスヘアの方向に誘導できる。「オルト射撃」で早めに止めることができる。",
        "iconUrl": "https://media.valorant-api.com/agents/95b78ed7-4637-86d9-7e41-71ba8c293152/abilities/ability1/displayicon.png",
        "effect": "smoke",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "harbor_e",
        "name": "Cove",
        "nameJa": "コーヴ",
        "description": "ディープに入る。「再発動」でスモークを発動する。「発射長押し」と「オルト射撃」で距離を調整できる。「リロード」で表示を切り替える。発動後、「再発動」でスモークを破壊可能なシールドに変化させる。",
        "iconUrl": "https://media.valorant-api.com/agents/95b78ed7-4637-86d9-7e41-71ba8c293152/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "harbor_x",
        "name": "Reckoning",
        "nameJa": "レコニング",
        "description": "レコニングを構える。「発射」で前方に進む視界を防ぐ壁を発生させる。壁に当たったエージェントに視界悪化状態とスロウ状態を付与する。「再発動」で早めに壁を停止できる。",
        "iconUrl": "https://media.valorant-api.com/agents/95b78ed7-4637-86d9-7e41-71ba8c293152/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "gekko": {
    "id": "gekko",
    "codename": "GEKKO",
    "nameJa": "ゲッコー",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#a3e635",
    "iconUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/fullportrait.png",
    "tagline": "ロサンゼルス出身のゲッコーは、固い絆で結ばれた暴れん坊のクリーチャーたちを率いている。敵を蹴散らしながら進むクリーチャーをゲッコーが追い、集め、力を合わせて戦い続ける。",
    "abilities": [
      {
        "key": "C",
        "id": "gekko_c",
        "name": "Mosh Pit",
        "nameJa": "モッシュピット",
        "description": "モッシュを構える。「発射」で投げる。「オルト射撃」で軽く放る。着弾するとゾーンを形成する。ゾーン内では時間経過で少しダメージを受ける。このゾーンは少ししてから爆発し、すべてのエージェントに大きなダメージを与える。  球体に戻る。",
        "iconUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "gekko_q",
        "name": "Wingman",
        "nameJa": "ウィングマン",
        "description": "破壊可能なウィングマンを構える。「発射」で前方に放つ。ウィングマンは最初に見つけた敵を追いかけて、接触した敵をスタンさせる。「オルト射撃」で、ウィングマンが指定されたスパイク設置サイトで設置または解除を行う。  球体に戻る。",
        "iconUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "gekko_e",
        "name": "Dizzy",
        "nameJa": "ディジー",
        "description": "破壊可能なディジーを構える。「発射」で投げる。視認した敵に向かってプラズマを放ち、命中した敵の視界を奪う。  球体に戻る。",
        "iconUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/abilities/ability2/displayicon.png",
        "effect": "flash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "gekko_x",
        "name": "Thrash",
        "nameJa": "スラッシュ",
        "description": "破壊可能なスラッシュを構える。「発射」で操作する。もう一度「発射」でスラッシュが前方に飛んで爆発し、範囲内のすべてのエージェントを拘束する。前方に飛んでいる際に「発射」で早めに爆発させることができる。  一度だけ球体に戻る。",
        "iconUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "deadlock": {
    "id": "deadlock",
    "codename": "DEADLOCK",
    "nameJa": "デッドロック",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#cbd5e1",
    "iconUrl": "https://media.valorant-api.com/agents/cc8b64c8-4b25-4ff9-6e7f-37b4da43d235/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/cc8b64c8-4b25-4ff9-6e7f-37b4da43d235/fullportrait.png",
    "tagline": "ノルウェー出身の工作員、デッドロックは最先端のナノワイヤー技術を駆使し、危険な襲撃の最中においても戦場の要所を確保する。その油断のない監視、そして不屈の獰猛さから逃れられる者はいない。",
    "abilities": [
      {
        "key": "C",
        "id": "deadlock_c",
        "name": "Barrier Mesh",
        "nameJa": "バリアメッシュ",
        "description": "バリアメッシュを構える。「発射」で投げる。着弾すると破壊可能なマーカーが形成され、短い時間をおいてマーカーが強固になる。マーカーがエージェントの移動を遮るバリアを発生させる。",
        "iconUrl": "https://media.valorant-api.com/agents/cc8b64c8-4b25-4ff9-6e7f-37b4da43d235/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "deadlock_q",
        "name": "Sonic Sensor",
        "nameJa": "ソニックセンサー",
        "description": "破壊可能なソニックセンサーを構える。「発射」で設置する。近くで敵が立てる音を検知して起動し、範囲内のすべてのエージェントをスタンさせる。ソニックセンサーは設置後、透明になる。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/cc8b64c8-4b25-4ff9-6e7f-37b4da43d235/abilities/ability1/displayicon.png",
        "effect": "recon",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "deadlock_e",
        "name": "GravNet",
        "nameJa": "グラヴィネット",
        "description": "グラヴィネットを構える。「発射」で投げる。「オルト射撃」で軽く放る。着弾時に爆発し、範囲内のすべてのエージェントが強制的にしゃがみ状態になり、移動速度が低下する。この効果は、ネットを除去するまで持続する。",
        "iconUrl": "https://media.valorant-api.com/agents/cc8b64c8-4b25-4ff9-6e7f-37b4da43d235/abilities/ability2/displayicon.png",
        "effect": "slow",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "deadlock_x",
        "name": "Annihilation",
        "nameJa": "アナイアレーション",
        "description": "アナイアレーションを構える。「発射」で前方に放ち、最初に命中した敵を捕らえるゾーンを形成する。捕らえられた敵は破壊可能なコクーンになり、端まで手繰り寄せられていく。コクーンが破壊されない限り、敵に致命的なダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/cc8b64c8-4b25-4ff9-6e7f-37b4da43d235/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "iso": {
    "id": "iso",
    "codename": "ISO",
    "nameJa": "アイソ",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#8b5cf6",
    "iconUrl": "https://media.valorant-api.com/agents/0e38b510-41a8-5780-5e8f-568b2a4f2d6c/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/0e38b510-41a8-5780-5e8f-568b2a4f2d6c/fullportrait.png",
    "tagline": "中国出身の雇われフィクサーであるアイソは、フロー状態に入って敵の勢力を解体する。彼は周囲のエネルギーを防弾の守りとして再構築しながら、命を懸けた次の決闘へと向かう。",
    "abilities": [
      {
        "key": "C",
        "id": "iso_c",
        "name": "Contingency",
        "nameJa": "コンティンジェンシー",
        "description": "コンティンジェンシーを構える。「発射」で前方に進み視界を防ぐ破壊できない壁を発生させる。「オルト射撃」で速度の遅い壁を発生させる。",
        "iconUrl": "https://media.valorant-api.com/agents/0e38b510-41a8-5780-5e8f-568b2a4f2d6c/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "iso_q",
        "name": "Undercut",
        "nameJa": "アンダーカット",
        "description": "アンダーカットを構える。「発射」で前方に放つ。すべてのエージェントに抑制状態と弱体化を付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/0e38b510-41a8-5780-5e8f-568b2a4f2d6c/abilities/ability1/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "iso_e",
        "name": "Double Tap",
        "nameJa": "ダブルタップ",
        "description": "フォーカスを発動する。次に受けるダメージを1回分無効化するシールドを獲得する。",
        "iconUrl": "https://media.valorant-api.com/agents/0e38b510-41a8-5780-5e8f-568b2a4f2d6c/abilities/ability2/displayicon.png",
        "effect": "heal",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "iso_x",
        "name": "Kill Contract",
        "nameJa": "キルコントラクト",
        "description": "キルコントラクトを構える。「発射」で前方にゾーンを形成する。このゾーンに最初に命中した敵と自身を異次元空間での決闘に引き込む。  決闘開始時、フォーカスを発動する。",
        "iconUrl": "https://media.valorant-api.com/agents/0e38b510-41a8-5780-5e8f-568b2a4f2d6c/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "clove": {
    "id": "clove",
    "codename": "CLOVE",
    "nameJa": "クローヴ",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#f472b6",
    "iconUrl": "https://media.valorant-api.com/agents/1dbf2edd-4729-0984-3115-daa5eed44993/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/1dbf2edd-4729-0984-3115-daa5eed44993/fullportrait.png",
    "tagline": "スコットランド出身のトラブルメーカー「クローヴ」は、激しい戦闘の最中も、冷たい死を迎えたときすらも敵に悪戯を仕掛ける。若き不死の存在であるクローヴは、死の向こう側からでさえ敵に疑念を抱かせ翻弄する。生ける世界への帰還はいつもほんの一瞬のことだから。",
    "abilities": [
      {
        "key": "C",
        "id": "clove_c",
        "name": "Pick-me-up",
        "nameJa": "ピック・ミー・アップ",
        "description": "クローヴがキルまたは事前にダメージを与えていた、デスした敵を対象に「発動」で、移動速度が増し、オーバーヒールを得る。",
        "iconUrl": "https://media.valorant-api.com/agents/1dbf2edd-4729-0984-3115-daa5eed44993/abilities/grenade/displayicon.png",
        "effect": "heal",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "clove_q",
        "name": "Meddle",
        "nameJa": "メドル",
        "description": "メドルを構える。「発射」で投げる。着弾時に爆発し、すべてのエージェントを衰弱状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/1dbf2edd-4729-0984-3115-daa5eed44993/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "clove_e",
        "name": "Ruse",
        "nameJa": "ルース",
        "description": "タクティカルマップを開く。「発射」でスモークの地点を指定する。「オルト射撃」でスモークを発動する。  クローヴはデス後もルースを発動して短時間のスモークを発生させられる。",
        "iconUrl": "https://media.valorant-api.com/agents/1dbf2edd-4729-0984-3115-daa5eed44993/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "clove_x",
        "name": "Not Dead Yet",
        "nameJa": "ノット・デッド・イェット",
        "description": "デス時、「発動」で自己蘇生の詠唱を行う。詠唱中、クローヴは実体を持たない存在となる。「再発動」で詠唱を早めに終える。蘇生後、キルまたはダメージアシストを達成すると生存状態を維持できる。",
        "iconUrl": "https://media.valorant-api.com/agents/1dbf2edd-4729-0984-3115-daa5eed44993/abilities/ultimate/displayicon.png",
        "effect": "heal",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "vyse": {
    "id": "vyse",
    "codename": "VYSE",
    "nameJa": "ヴァイス",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#a78bfa",
    "iconUrl": "https://media.valorant-api.com/agents/efba5359-4016-a1e5-7626-b1ae76895940/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/efba5359-4016-a1e5-7626-b1ae76895940/fullportrait.png",
    "tagline": "金属を操る戦術家であるヴァイスは、液体金属を駆使して敵を孤立させ、罠にかけて無力化する。狡猾さと策略によって敵を操り、戦場そのものを恐れさせる。",
    "abilities": [
      {
        "key": "C",
        "id": "vyse_c",
        "name": "Razorvine",
        "nameJa": "レーザーヴァイン",
        "description": "破壊可能なレーザーヴァインを構える。「発射」で投げる。レーザーヴァインは着弾後、透明になる。「インタラクト」でゾーンを形成する。ゾーンを通過するすべてのエージェントにスロウ状態を付与してダメージを与える。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/efba5359-4016-a1e5-7626-b1ae76895940/abilities/grenade/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "vyse_q",
        "name": "Shear",
        "nameJa": "シアー",
        "description": "シアーを構える。「発射」で設置する。シアーは設置後、透明になる。敵が上を通ると発動し、少しして破壊できない壁を短時間形成する。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/efba5359-4016-a1e5-7626-b1ae76895940/abilities/ability1/displayicon.png",
        "effect": "wall",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "vyse_e",
        "name": "Arc Rose",
        "nameJa": "アークローズ",
        "description": "破壊可能なアークローズを構える。「発射」で設置する。「オルト射撃」で壁を貫通させて設置する。「再発動」で視線を向けていたエージェント全員にフラッシュ効果を与える。   回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/efba5359-4016-a1e5-7626-b1ae76895940/abilities/ability2/displayicon.png",
        "effect": "flash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "vyse_x",
        "name": "Steel Garden",
        "nameJa": "スチールガーデン",
        "description": "スチールガーデンを構える。「発射」でゾーンの準備をする。少しすると、範囲内の敵のプライマリ武器を使用不能にする。",
        "iconUrl": "https://media.valorant-api.com/agents/efba5359-4016-a1e5-7626-b1ae76895940/abilities/ultimate/displayicon.png",
        "effect": "slow",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "tejo": {
    "id": "tejo",
    "codename": "TEJO",
    "nameJa": "テホ",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#f59e0b",
    "iconUrl": "https://media.valorant-api.com/agents/b444168c-4e35-8076-db47-ef9bf368f384/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/b444168c-4e35-8076-db47-ef9bf368f384/fullportrait.png",
    "tagline": "テホはコロンビア出身の退役軍人であり、諜報コンサルタントだ。彼の弾道誘導システムは敵に陣地を明け渡すか、または命を差し出すかの選択を迫る。その精密な攻撃は敵を揺るがし、彼の狙いのもとに押さえ込む。",
    "abilities": [
      {
        "key": "C",
        "id": "tejo_c",
        "name": "Stealth Drone",
        "nameJa": "ステルスドローン",
        "description": "破壊可能なステルスドローンを構える。「発射」で操作する。もう一度「発射」で範囲内の敵と視界に入った敵を露見と抑制状態にする。",
        "iconUrl": "https://media.valorant-api.com/agents/b444168c-4e35-8076-db47-ef9bf368f384/abilities/grenade/displayicon.png",
        "effect": "recon",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "tejo_q",
        "name": "Special Delivery",
        "nameJa": "スペシャルデリバリー",
        "description": "スペシャルデリバリーを構える。「発射」で射出する。「オルト射撃」で射出すると1回バウンドする。何らかの表面に触れると爆発し、範囲内のすべてのエージェントをスタンさせ、ダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/b444168c-4e35-8076-db47-ef9bf368f384/abilities/ability1/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "tejo_e",
        "name": "Guided Salvo",
        "nameJa": "誘導サルヴォ",
        "description": "タクティカルマップを開く。「発射」で地点を指定する。「オルト射撃」でミサイルを指定地点に発射する。ミサイルは着弾すると繰り返しパルスを発し、範囲内のすべてのエージェントにダメージを与える。",
        "iconUrl": "https://media.valorant-api.com/agents/b444168c-4e35-8076-db47-ef9bf368f384/abilities/ability2/displayicon.png",
        "effect": "damage",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "tejo_x",
        "name": "Armageddon",
        "nameJa": "アルマゲドン",
        "description": "タクティカルマップを開く。「発射」で地点と方向を指定し、もう一度「発射」で波状攻撃を発生させる。この攻撃は、範囲内のすべてのエージェントに大ダメージを与える。「オルト射撃」で地点の指定をキャンセルする。",
        "iconUrl": "https://media.valorant-api.com/agents/b444168c-4e35-8076-db47-ef9bf368f384/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "waylay": {
    "id": "waylay",
    "codename": "WAYLAY",
    "nameJa": "ウェイレイ",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#f472b6",
    "iconUrl": "https://media.valorant-api.com/agents/df1cb487-4902-002e-5c17-d28e83e78588/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/df1cb487-4902-002e-5c17-d28e83e78588/fullportrait.png",
    "tagline": "プリズムの力を使いこなすタイ出身のウェイレイは、光そのものへと姿を変えて戦場を駆け抜け、光の欠片を貫き標的を倒す。そして一瞬のうちに安全な場所へと舞い戻るのだ。",
    "abilities": [
      {
        "key": "C",
        "id": "waylay_c",
        "name": "Saturate",
        "nameJa": "サチュレート",
        "description": "サチュレートを構える。「発射」で投げる。着弾時に爆発し、すべてのエージェントに行動妨害を付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/df1cb487-4902-002e-5c17-d28e83e78588/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "waylay_q",
        "name": "Lightspeed",
        "nameJa": "ライトスピード",
        "description": "ライトスピードを構える。「発射」で前方に2回ダッシュする。「オルト射撃」で前方に1回ダッシュする。  最初のダッシュのみ、上に向かって発動できる。",
        "iconUrl": "https://media.valorant-api.com/agents/df1cb487-4902-002e-5c17-d28e83e78588/abilities/ability1/displayicon.png",
        "effect": "dash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "waylay_e",
        "name": "Refract",
        "nameJa": "リフラクト",
        "description": "現在地にマーカーを設置する。「再発動」でマーカーの位置に移動する。移動中はウェイレイがデバフ効果無効になるが、敵の姿が見えなくなる。  敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/df1cb487-4902-002e-5c17-d28e83e78588/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "waylay_x",
        "name": "Convergent Paths",
        "nameJa": "コンバージェントパス",
        "description": "コンバージェントパスを構える。「発射」で移動速度が増し、前方に進むゾーンを形成する。ゾーンは範囲内のすべてのエージェントに行動妨害を付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/df1cb487-4902-002e-5c17-d28e83e78588/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "veto": {
    "id": "veto",
    "codename": "VETO",
    "nameJa": "ヴィトー",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#38bdf8",
    "iconUrl": "https://media.valorant-api.com/agents/92eeef5d-43b5-1d4a-8d03-b3927a09034b/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/92eeef5d-43b5-1d4a-8d03-b3927a09034b/fullportrait.png",
    "tagline": "セネガル出身のヴィトーは制御不能なDNA変異によって力を得た武闘派の精鋭だ。敵のパワーとテクノロジーを無効化し、戦いのルールを塗り替える。戦場にヴィトーがいるなら、確実なのは銃撃だけだ。",
    "abilities": [
      {
        "key": "C",
        "id": "veto_c",
        "name": "Crosscut",
        "nameJa": "クロスカット",
        "description": "破壊可能なクロスカットを構える。「発射」で設置する。範囲内で「インタラクト」で、設置場所にテレポートする。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/92eeef5d-43b5-1d4a-8d03-b3927a09034b/abilities/grenade/displayicon.png",
        "effect": "dash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "veto_q",
        "name": "Chokehold",
        "nameJa": "チョークホールド",
        "description": "破壊可能なチョークホールドを構える。「発射」で投げる。チョークホールドは着弾後、透明になる。範囲内の可視状態の敵を検知すると起動し、敵の聴覚を奪い、衰弱状態を付与して、束縛する。  購入フェーズ中に回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/92eeef5d-43b5-1d4a-8d03-b3927a09034b/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "veto_e",
        "name": "Interceptor",
        "nameJa": "インタセプター",
        "description": "破壊可能なインターセプターを構える。「発射」で設置する。「再発動」で発動する。起動している間、射撃可能またはエージェントに当たると跳ね返る敵のアビリティーが範囲内か視界に入ると破壊する。  回収可能。",
        "iconUrl": "https://media.valorant-api.com/agents/92eeef5d-43b5-1d4a-8d03-b3927a09034b/abilities/ability2/displayicon.png",
        "effect": "damage",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "veto_x",
        "name": "Evolution",
        "nameJa": "エヴォリューション",
        "description": "エヴォリューション状態になる。  エヴォリューションになるとバトルスティムを獲得し、継続的に回復し、武器によるものを除くすべてのデバフやダメージを無効化する。",
        "iconUrl": "https://media.valorant-api.com/agents/92eeef5d-43b5-1d4a-8d03-b3927a09034b/abilities/ultimate/displayicon.png",
        "effect": "overclock",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "miks": {
    "id": "miks",
    "codename": "MIKS",
    "nameJa": "ミクス",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#34d399",
    "iconUrl": "https://media.valorant-api.com/agents/7c8a4701-4de6-9355-b254-e09bc2a34b72/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/7c8a4701-4de6-9355-b254-e09bc2a34b72/fullportrait.png",
    "tagline": "クロアチア出身のミクスは、純粋な音のエネルギーをまといステージに立つ。ほとばしる情熱と音の力で仲間を奮い立たせ、戦場にテンポを刻みながらチームをひとつに導く。",
    "abilities": [
      {
        "key": "C",
        "id": "miks_c",
        "name": "M-pulse",
        "nameJa": "M-パルス",
        "description": "破壊可能なM-パルスを構える。「オルト射撃」でスタンと回復の効果を切り替える。「発射」で投げる。着弾すると繰り返しパルスを発し、範囲内のエージェントに選択した効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/7c8a4701-4de6-9355-b254-e09bc2a34b72/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "miks_q",
        "name": "Harmonize",
        "nameJa": "ハーモナイズ",
        "description": "ハーモナイズを構える。指定した味方に「発射」すると、その味方と自分にバトルスティムと移動速度上昇を付与する。発動中かつハーモナイズを受けたエージェントが両方生存している状態でキルできた場合、バフの効果が延長される。「オルト射撃」で自分自身に効果を付与できるが、その場合は延長は行われない。",
        "iconUrl": "https://media.valorant-api.com/agents/7c8a4701-4de6-9355-b254-e09bc2a34b72/abilities/ability1/displayicon.png",
        "effect": "recon",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "miks_e",
        "name": "Waveform",
        "nameJa": "ウェーブフォーム",
        "description": "タクティカルマップを開く。「発射」でスモークの地点を指定する。「オルト射撃」でスモークを発動する。",
        "iconUrl": "https://media.valorant-api.com/agents/7c8a4701-4de6-9355-b254-e09bc2a34b72/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "miks_x",
        "name": "Bassquake",
        "nameJa": "ベースクエイク",
        "description": "ベースクエイクを構える。「発射」で前方に進むゾーンを形成する。ゾーンは範囲内のすべてのエージェントの聴覚を奪い、ノックバックし、スロウ状態を付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/7c8a4701-4de6-9355-b254-e09bc2a34b72/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "hush": {
    "id": "hush",
    "codename": "HUSH",
    "nameJa": "ハッシュ",
    "role": "Duelist",
    "roleJa": "デュエリスト",
    "accentHex": "#94a3b8",
    "iconUrl": "https://media.valorant-api.com/agents/ddd5a15c-4fbe-42fa-3789-11a55ca5ee04/displayicon.png",
    "portraitUrl": "https://media.valorant-api.com/agents/ddd5a15c-4fbe-42fa-3789-11a55ca5ee04/fullportrait.png",
    "tagline": "中国出身の工作員ハッシュは、念動力で最高機密事件を解決する。非常に緻密で優雅な戦い方を好み、戦闘時には空中で軌道を自在に操るアビリティーで敵を翻弄し、相手を追いやって空中に浮かび上がらせとどめを刺す。",
    "abilities": [
      {
        "key": "C",
        "id": "hush_c",
        "name": "Flow",
        "nameJa": "フロー",
        "description": "アンカーを生成する。ハッシュが空中にいる場合は、その場で少し浮遊する。少し時間を置いた後、アンカーに向かって突進する。",
        "iconUrl": "https://media.valorant-api.com/agents/ddd5a15c-4fbe-42fa-3789-11a55ca5ee04/abilities/grenade/displayicon.png",
        "effect": "damage",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "hush_q",
        "name": "Flashbulb",
        "nameJa": "フラッシュバルブ",
        "description": "フラッシュバルブを構える。「発射」で投げる。「オルト射撃」で準備する。「再発動」でクロスヘアの方向に誘導する。何らかの表面に当たるか少し時間が経つと爆発し、視線を向けていたエージェント全員にフラッシュ効果を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/ddd5a15c-4fbe-42fa-3789-11a55ca5ee04/abilities/ability1/displayicon.png",
        "effect": "flash",
        "cooldown": 10,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "hush_e",
        "name": "Displacement",
        "nameJa": "ディスプレイスメント",
        "description": "ディスプレイスメントを構える。「発射」で投げる。「オルト射撃」で準備する。「再発動」でクロスヘアの方向に誘導する。何らかの表面に当たるか少し時間が経つと爆発し、すべてのエージェントを中心に向かって引っ張る。エージェントが他のエージェントや何らかの表面に接触すると、スタンを付与する。  敵を2回キルするたびにリセットされる。",
        "iconUrl": "https://media.valorant-api.com/agents/ddd5a15c-4fbe-42fa-3789-11a55ca5ee04/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "hush_x",
        "name": "Suspension",
        "nameJa": "サスペンション",
        "description": "サスペンションの準備をする。「発射」で前方に放ち、クロスヘアで操作する。「再発動」かもう一度「発射」で爆発し、範囲内のすべてのエージェントを浮遊させる。",
        "iconUrl": "https://media.valorant-api.com/agents/ddd5a15c-4fbe-42fa-3789-11a55ca5ee04/abilities/ultimate/displayicon.png",
        "effect": "damage",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "oishi": {
    "id": "oishi",
    "codename": "OISHI",
    "nameJa": "大石 有里",
    "role": "Sentinel",
    "roleJa": "センチネル",
    "accentHex": "#22d3ee",
    "iconUrl": "/images/agents/oishi_icon.png?v=4",
    "portraitUrl": "/images/agents/oishi_portrait.png?v=4",
    "tagline": "元SEの堅牢なシステム防衛とサポートを担うセンチネル「大石 有里」。バグトラップとファイアウォールで侵攻を封じ、味方を支える。",
    "abilities": [
      {
        "key": "C",
        "id": "oishi_c",
        "name": "Bug Trap",
        "nameJa": "バグトラップ",
        "description": "小型センサーを設置。敵を検知すると警告音と共に2秒間のスロウと壁越しハイライトを付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 14,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "oishi_q",
        "name": "Firewall",
        "nameJa": "ファイアウォール",
        "description": "直線上に半透明のデジタル障壁を展開（耐久値制）。敵の弾丸と視線を遮断し、味方の弾丸は通過させる。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 16,
        "maxCharges": 1
      },
      {
        "key": "E",
        "id": "oishi_e",
        "name": "System Recovery",
        "nameJa": "システムリカバリ",
        "description": "自身または視界内の味方1人のHPとアーマーを急速回復する固有スキル。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/ability2/displayicon.png",
        "effect": "heal",
        "cooldown": 16,
        "maxCharges": 1
      },
      {
        "key": "X",
        "id": "oishi_x",
        "name": "Happy Campus",
        "nameJa": "楽しい学校生活！",
        "description": "広範囲のサポートフィールドを展開。範囲内の味方の射撃速度・リロード・移動速度を強化しデバフを無効化（ULT 7pt）。",
        "iconUrl": "https://media.valorant-api.com/agents/9f0d8ba9-4140-b941-57d3-a7ad57c6b417/abilities/ability1/displayicon.png",
        "effect": "overclock",
        "cooldown": 26,
        "maxCharges": 1
      }
    ]
  },
  "ube": {
    "id": "ube",
    "codename": "UBE",
    "nameJa": "宇部",
    "role": "Controller",
    "roleJa": "コントローラー",
    "accentHex": "#6366f1",
    "iconUrl": "/images/agents/ube_icon.png?v=4",
    "portraitUrl": "/images/agents/ube_portrait.png?v=4",
    "tagline": "両手を真横に広げたTポーズによる圧倒的な空間制圧と視線遮断を操るコントローラー「宇部」。戦場の射線を一挙に封鎖する。",
    "abilities": [
      {
        "key": "C",
        "id": "ube_c",
        "name": "Wide Block",
        "nameJa": "ワイドブロック",
        "description": "超広幅のTポーズ・ホログラム障壁を前方に展開し、敵の移動と射線を物理的に遮断する。",
        "iconUrl": "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/abilities/grenade/displayicon.png",
        "effect": "wall",
        "cooldown": 16,
        "maxCharges": 1
      },
      {
        "key": "Q",
        "id": "ube_q",
        "name": "Intimidating Smile",
        "nameJa": "威圧のスマイル",
        "description": "前方にオーラ弾を放ち、命中範囲の敵に数秒間、武器の拡散と反動を大幅に悪化させるデバフを付与する。",
        "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ability1/displayicon.png",
        "effect": "slow",
        "cooldown": 12,
        "maxCharges": 2
      },
      {
        "key": "E",
        "id": "ube_e",
        "name": "Horizon Smoke",
        "nameJa": "ホライゾンスモーク",
        "description": "横に3連連結したスモークを同時に展開し、広範囲の視線を一挙に遮断する固有スキル。",
        "iconUrl": "https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ability2/displayicon.png",
        "effect": "smoke",
        "cooldown": 15,
        "maxCharges": 2
      },
      {
        "key": "X",
        "id": "ube_x",
        "name": "Absolute T-Pose",
        "nameJa": "絶対領域・Tポーズ",
        "description": "自身を中心に巨大ドームを展開。外部からの視線を遮断し、範囲内の敵を近接武器のみに制限する（ULT 7pt）。",
        "iconUrl": "https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ultimate/displayicon.png",
        "effect": "smoke",
        "cooldown": 28,
        "maxCharges": 1
      }
    ]
  },
  "ito": {
    "id": "ito",
    "codename": "ITO",
    "nameJa": "伊藤 晋平",
    "role": "Initiator",
    "roleJa": "イニシエーター",
    "accentHex": "#38bdf8",
    "iconUrl": "/images/agents/ito_icon.png?v=4",
    "portraitUrl": "/images/agents/ito_portrait.png?v=4",
    "tagline": "元アナウンサーの「声（索敵・音波）」と「風（エントリー加速）」で戦況を動かすイニシエーター「伊藤 晋平」。",
    "abilities": [
      {
        "key": "C",
        "id": "ito_c",
        "name": "Solution Pitch",
        "nameJa": "ソリューション提案",
        "description": "前方にホログラム資料を投擲。着弾起爆で視界内の敵にフラッシュ（盲目効果）を与える。",
        "iconUrl": "https://media.valorant-api.com/agents/eb93336a-449b-9c1b-0a54-a891f7921d69/abilities/ability2/displayicon.png",
        "effect": "flash",
        "cooldown": 12,
        "maxCharges": 2
      },
      {
        "key": "Q",
        "id": "ito_q",
        "name": "Voice Sonar",
        "nameJa": "ボイスソナー",
        "description": "壁を貫通する指向性音波パルスを放ち、2回のパルスで範囲内の敵シルエットをハイライトする。",
        "iconUrl": "https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ability2/displayicon.png",
        "effect": "recon",
        "cooldown": 15,
        "maxCharges": 1
      },
      {
        "key": "E",
        "id": "ito_e",
        "name": "Tailwind Cheer",
        "nameJa": "追い風エール",
        "description": "指定方向へ気流トンネルを生成（2チャージ）。気流に乗った味方の移動速度を大幅に加速する。",
        "iconUrl": "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ability2/displayicon.png",
        "effect": "dash",
        "cooldown": 14,
        "maxCharges": 2
      },
      {
        "key": "X",
        "id": "ito_x",
        "name": "Live Broadcast",
        "nameJa": "緊急生放送",
        "description": "広範囲ジャミング領域を展開。範囲内の敵のミニマップを無効化し、被ダメージを増加させる（ULT 8pt）。",
        "iconUrl": "https://media.valorant-api.com/agents/dade69b4-4f5a-8528-247b-219e5a1facd6/abilities/ultimate/displayicon.png",
        "effect": "recon",
        "cooldown": 30,
        "maxCharges": 1
      }
    ]
  }
};
