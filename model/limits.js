// How far each joint goes, in degrees, and where the number comes from. Used only while the switch 「関節の限界」 is on.
// sure: 'ref' = published reference value · 'measured' = mean of a study · 'guess' = joined up between such values by us
import { Quaternion as Q, Vector3 as V, Euler } from 'three'

const D = Math.PI / 180, DOWN = new V(0, -1, 0), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const SOURCES = {
  nasa: { title: 'NASA-STD-3000 第I巻 図3.3.2.3.1-1（1979〜80年、宇宙飛行士候補の男性192人・女性22人）。男女の5〜95百分位から選択。首の後屈は男性の下端', url: 'https://standards.nasa.gov/system/files/tmp/MSIS%20NASA-STD-3000-V1_0.pdf', label: 'NASA 男192人・女22人' },
  cdc: { title: 'CDC 関節可動域調査（20〜44歳の男女別平均。全世代674人、年齢群の人数は表に記載なし）', url: 'https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html', label: 'CDC 全年齢674人、20〜44歳の人数不明' },
  cdcStudy: { title: 'Soucie 2011（CDC調査、2〜69歳の674人）', url: 'https://pubmed.ncbi.nlm.nih.gov/21070485/' },
  cfr: { title: '38 CFR 4.71a 注2（評価用の規定値。人数なし）首の前後各45°・回旋80°、胸腰部の前屈90°・伸展30°', url: 'https://www.ecfr.gov/current/title-38/chapter-I/part-4/subpart-B/subject-group-ECFRd3005f7d828ea7b/section-4.71a', label: '38 CFR 4.71a 規定値、人数なし' },
  youdas: { title: 'Youdas 2008：座って前屈したときの股関節の角度（男性 80±9°、女性 92±10°、212人）', url: 'https://doi.org/10.1519/JSC.0b013e31815f5b7d' },
  hall: { label: 'Hall 50人', title: 'Hall 2017：体重をかけて膝を前に出したときの足首の角度（39.0±4.6°、50人）', url: 'https://doi.org/10.1016/j.jsams.2016.11.001' },
  cervUp: { title: 'Ishii 2004：頭を回したときの上位頸椎（後頭骨〜C2で片側 約38°、15人のMRI）', url: 'https://doi.org/10.1097/01.brs.0000116998.55056.3c' },
  cervLow: { title: 'Ishii 2004：頭を回したときの下位頸椎（C2〜T1で片側 約18°、10人のMRI）', url: 'https://doi.org/10.1097/01.brs.0000147806.31675.6b' },
  thorTurn: { title: 'Fujimori 2012：体をひねったときの胸椎（T1〜L1で片側 24.9±4.9°、13人のCT）', url: 'https://doi.org/10.1097/BRS.0b013e318267254b' },
  thorSide: { title: 'Fujimori 2014：横に曲げたときの胸椎（T1〜L1で 15.6±6.3°、15人のCT）', url: 'https://doi.org/10.1016/j.spinee.2013.11.054' },
  lumTurn: { title: 'Fujii 2007：体をひねったときの腰椎（1か所につき 1.2〜1.7°、10人のMRI）', url: 'https://doi.org/10.1007/s00586-007-0373-3' },
  bend: { title: 'Tafazzol 2014：前屈の腰椎 60.2°と骨盤 53.0°、その進み方（8人）', url: 'https://doi.org/10.1016/j.clinbiomech.2013.10.021' },
  esola: { title: 'Esola 1996：前屈の腰椎と股関節の分担。0〜30°で1.9対1、30〜60°で0.9対1、60〜90°で0.4対1（41人）', url: 'https://doi.org/10.1097/00007632-199601010-00017' },
  burnett: { title: 'Burnett 2008：曲げきる・反らしきると腰椎のひねりが減る（18人）', url: 'https://doi.org/10.1016/j.math.2007.01.016' },
  murray: { title: 'Murray 2002：立って脚を上げる角度の18.1%は骨盤の後傾（14人）', url: 'https://doi.org/10.1016/s0268-0033(01)00115-2' },
  ludewig: { title: 'Ludewig 2009：腕を上げるときの肩甲骨と鎖骨（12人）', url: 'https://doi.org/10.2106/JBJS.G.01483' },
  ludewig04: { title: 'Ludewig 2004（要旨）：腕を上げたときの鎖骨の挙上は最大11〜15°、後退は最大15〜29°（30人）', url: 'https://doi.org/10.2519/jospt.2004.34.3.140' },
  shirai: { title: 'Shirai 2024：腕を後ろに引くとき、肩甲骨は30°まで後ろに傾き、その先は前に傾く。上と外への回旋は最後まで増える（座位、22人）', url: 'https://doi.org/10.1016/j.jbiomech.2024.112019' },
  roren: { title: 'Roren 2024：片腕を真上まで上げると、下部胸椎が約10°伸び、頸椎（C3〜C7）が約15°前へ曲がり、頭は環椎の上で約7°反る（10人のX線）', url: 'https://doi.org/10.1186/s12891-024-08093-7' },
  kebaetse: { title: 'Kebaetse 1999：背中を丸めると腕の上がる角度が23.6±10.7°減る（34人）', url: 'https://doi.org/10.1016/s0003-9993(99)90088-6' },
  narimani: { title: 'Narimani 2018：立って体をひねりきると、胸椎33.5〜37.1°、骨盤27.2〜31.6°、腰椎7.5〜9.2°（22人）', url: 'https://doi.org/10.1016/j.jbiomech.2018.01.017' },
  yildirim: { title: 'Yıldırım 2018：股関節90°で、ひざを伸ばしきれない角度（男性17.1±9.1°、女性9.8±5.7°）', url: 'https://doi.org/10.4274/balkanmedj.2017.1517' },
  dillen: { title: 'Van Dillen 2000：ひざを曲げると、股関節が後ろへ伸びにくくなる（ひざを伸ばすと約9°大きく伸びる）', url: 'https://pubmed.ncbi.nlm.nih.gov/10871142/' },
  digiovanni: { label: 'DiGiovanni 対照34人', title: 'DiGiovanni 2002：足首の背屈は、ひざを伸ばして13.1°、90°曲げて22.3°（対照群34人）', url: 'https://doi.org/10.2106/00004623-200206000-00010' },
  chan: { label: 'Chan 400人', title: 'Chan 2019：体重をかけた背屈は、ひざを20°曲げると伸ばしたときより6.0±3.5°大きい（400人）', url: 'https://doi.org/10.1016/j.fas.2018.04.002' },
  michelson: { title: 'Michelson 2021：親指を反らすほど、足首の背屈が減る', url: 'https://doi.org/10.1016/j.fas.2020.07.007' },
  goldmann: { title: 'Goldmann 2012：長母趾屈筋の長さは、親指1°で0.22mm、足首1°で0.50mm変わる', url: 'https://doi.org/10.1111/j.1469-7580.2012.01524.x' },
  franko: { title: 'Franko 2011：深指屈筋腱が指の関節を通る距離（人差し指で15.5、10.7、7.7mm）', url: 'https://doi.org/10.1016/j.jbiomech.2011.04.025' },
  knutson: { title: 'Knutson 2000：手首を反らすと、指の伸びを止めるのは主に前腕からの長い筋', url: 'https://doi.org/10.1016/s0021-9290(00)00159-7' },
  han: { label: 'Han 151人', title: 'Han 2015：股関節の回旋。うつ伏せ（股関節0°）で外51°・内47°、座って（90°）外43°・内43°（日本人の学生151人）', url: 'https://doi.org/10.1589/jpts.27.441' },
  arkel: { title: 'van Arkel 2015：股関節の回旋は、曲げ・伸ばし・開き・寄せの端に近づくほど狭い。伸ばすと内へ、曲げると外へ寄る。開きは60〜90°曲げたところで最も広い（提供された股関節9つ）', url: 'https://doi.org/10.1016/j.jbiomech.2015.09.002' },
  khamis: { title: 'Khamis 2015：外側を20°高くした台に両足で立つと、かかとが平均6.5°外へ傾き、すねが4.8°、太ももが3.6°内へ回り、骨盤が1.1°前傾する（35人）', url: 'https://doi.org/10.1515/hukin-2015-0037' },
  pinto: { title: 'Pinto 2008：10°の台に両足で立つと骨盤が1.57°前傾、片足だけなら1.41°前傾して1.46°横に傾く（14人）', url: 'https://doi.org/10.1016/j.math.2007.06.004' },
  sichting: { title: 'Sichting 2021：足の親指を反らすと、立った姿勢で1°につき土踏まずが0.21mm、座った姿勢で0.19mm上がる（25人）', url: 'https://doi.org/10.1371/journal.pone.0249965' },
  wang: { title: 'Wang 1998（要旨）：腕の位置による上腕の回旋範囲の違い（平均94〜157°、男性7人）', url: 'https://doi.org/10.1016/s0021-9290(98)00098-0' },
  browne: { title: 'Browne 1990（要旨）：最大挙上に伴う約35°の外旋（遺体9肩）', url: 'https://doi.org/10.1302/0301-620X.72B5.2211768' },
  mccully: { title: 'McCully 2005：肩を外に回せる範囲は、腕を上げる向きが変わっても差が見つからない。内に回せる範囲は変わる（16人）', url: 'https://doi.org/10.1016/j.jse.2005.05.003' },
  edmondston: { title: 'Edmondston 2007：背中を丸めると胸椎のひねりが減る。反らしたときは減らない（52人）', url: 'https://doi.org/10.1016/j.jmpt.2007.01.010' },
  neckTurn: { title: '首を曲げきって回すと46.4±3.6°、横に曲げきって回すと37.6±4.3°（関節のやわらかすぎない人、2018年）', url: 'https://doi.org/10.1080/10669817.2018.1527565' },
  nawoczenski: { title: 'Nawoczenski 1999：親指の付け根の反りは、つま先立ちで平均58°、歩行で42°（33人）', url: 'https://doi.org/10.2106/00004623-199903000-00009' },
  hemmerich: { title: 'Hemmerich 2006：しゃがむ・ひざまずく動作の股・膝・足首の角度（30人）', url: 'https://doi.org/10.1002/jor.20114' }
}
// Shared ends in degrees. The third field of a row overrides its group's evidence.
export const ROM = { neckBack: 65, neckTurn: 80, shoulderBack: 60, ulna: 43, hipBack: 17, knee: 135, kneeExtension: 1, plantar: 55 }
export const FINGER_ENDS = { mp: [0, 90], pip: [0, 100], dip: [0, 80], thumb: { mp: [-20, 40], ip: [-10, 50] } }
const guess = { sure: 'guess', from: [] }
const reference = (...from) => ({ sure: 'ref', from })
const nasa = reference('nasa'), cdc = reference('cdc')
export const LIMITS = {
  neck: { name: '首', rows: [['前に曲げる', 60], ['後ろに反らす', ROM.neckBack], ['横に曲げる', 50], ['ひねる', ROM.neckTurn, reference('nasa', 'cfr')]], sure: 'ref', from: ['nasa', 'cfr', 'cervUp', 'cervLow', 'neckTurn'], note: '後屈は男性の下側の値65.4°を整数に丸め、女性の下側の値は未確認のため除外。前に曲げきった首では、ひねりは45°までで、その多くを上位頸椎が受け持ちます。横に曲げきった首では38°までです。どちらも測定値に合わせ、途中の減り方と、反らしたときに減る量は推定です。' },
  trunk: { name: '胴体', rows: [['前に曲げる', 45], ['後ろに反らす', 30, reference('cfr')], ['横に曲げる', 50], ['ひねる', 40]], sure: 'guess', from: ['cfr', 'narimani', 'thorTurn', 'thorSide', 'lumTurn', 'bend', 'esola', 'burnett', 'edmondston'], note: '前屈は骨盤を除くので胸腰部の規定値90°を使わず、おじぎで背骨が担う約42°を5°刻みで切り上げました（Esola 41人）。ひねりは立位の胸椎と腰椎の合計から40°としました（Narimani 22人）。側屈は全体を倒す作図用の推定で、規定値30°より大きめです。回旋も規定値30°を超えます。ひねりは主に胸椎、前後の曲げは主に腰椎に配分。おじぎの腰と股関節の分担は、41人の平均に合わせています。丸めるとひねりが減り、反らしてもほとんど減らないことは研究どおり、減る量（丸めて最大35%、反らして最大10%）は推定です。' },
  shoulder: { name: '肩', rows: [['前に上げる', 180], ['横に上げる', 180], ['後ろに引く', ROM.shoulderBack], ['水平に内へ', 135, guess], ['水平に後ろへ', 30, guess], ['外に回す', 60, guess], ['内に回す', 80, guess]], sure: 'ref', from: ['nasa', 'shirai', 'roren', 'kebaetse', 'mccully', 'wang', 'browne'], note: '水平の端と回旋の端は推定です。回旋は皮膚補正と同じ基準で、腕を下ろした姿勢の値です。横に90°上げると外90°・内70°。前に90°上げたときは、前腕を真上に立てたところが外への端です（McCully 16人の傾向をもとにした推定）。前での内への端は推定です。腕を上げると回せる幅が変わり、内に回したままでは上げきれません。内外の合計は最大160°とし、挙上150°で110°、真上で100°としました。真上ではひじを直角に曲げ、前腕を体の内側から後ろへ10°向けた位置を0°とし、外へ35°を範囲の中心にしています。幅と中心の置き方、途中の基準と限界は推定です。背中を丸めるほど上がる角度は少しずつ減り、30°丸めたところで平均の23.6°（個人差±10.7°）減ります。減り方の途中と、30°という目安は推定です。両腕を上げたときの背骨の動きは、片腕の値を使っています（推定）。' },
  girdle: { name: '肩甲帯', rows: [['すくめる', 20], ['下げる', 10], ['前に出す', 20], ['後ろに引く', 20]], sure: 'guess', from: ['ludewig04', 'ludewig'], note: '腕を上げると鎖骨も動くので、さらにすくめたり後ろに引いたりできる量が減ります。腕を下ろした位置からの鎖骨の挙上は合計25°（推定）までです。後退は腕を上げた研究の最大値29°を使いました。すくめを加えたときにもこの上限を使うことと、端に近づいたときの減り方は推定です。' },
  elbow: { name: 'ひじ', rows: [['曲げる', 145], ['伸ばす', 5, cdc]], sure: 'ref', from: ['nasa', 'cdc'], note: '伸展は女性4.7°を丸めた値です。男性の平均は0.8°です。' },
  wrist: { name: '前腕と手首', rows: [['手のひらを下へ', 90], ['手のひらを上へ', 90], ['手のひら側へ', 90], ['手の甲側へ', 70], ['小指側へ', ROM.ulna], ['親指側へ', 25]], sure: 'ref', from: ['nasa'], note: '手のひらを上に向ける端は女性の下側の値90.4°を丸めました。小指側は男女の範囲が重なる上端です。' },
  hip: { name: '股関節', rows: [['曲げる（ひざを曲げて）', 125], ['曲げる（ひざを伸ばして）', 90, guess], ['後ろに引く', ROM.hipBack, cdc], ['外に開く', 45], ['内に寄せる', 20, guess], ['外に回す（股関節を伸ばして）', 51, reference('han')], ['内に回す（股関節を伸ばして）', 47, reference('han')], ['外・内に回す（股関節を90°曲げて）', 43, reference('han')]], sure: 'ref', from: ['nasa', 'cdc', 'youdas', 'murray', 'han', 'arkel'], note: '後ろは男性17.4°・女性18.1°の小さい方を丸めました。ひざを伸ばした屈曲は骨盤の分を含む推定。回す角度は日本人151人の平均です。深く曲げる、後ろに引く、大きく開く、内に寄せると、回せる範囲は狭くなります。狭くなることは研究どおり、その量と、60〜90°曲げたときの開き60°は推定です。脚を上げると、角度の18%を骨盤の後傾が受け持ちます。ひざを伸ばすとハムストリングスが、ひざを深く曲げて後ろに引くと大腿直筋が、先に伸びきって止めます。' },
  knee: { name: 'ひざ', rows: [['曲げる', ROM.knee], ['曲げる（しゃがむ・ひざをつく）', 150, guess], ['伸ばす', ROM.kneeExtension, cdc]], sure: 'ref', from: ['nasa', 'hemmerich', 'cdc'], note: '伸展は男性1.0°・女性1.6°の小さい方です。荷重時の深い屈曲は動作研究（Hemmerich 30人）を参考にした推定です。' },
  ankle: { name: '足首', rows: [['つま先を上げる（ひざを伸ばして）', 13, reference('digiovanni')], ['つま先を上げる（ひざを曲げて）', 20, reference('digiovanni')], ['体重をかけて上げる（ひざを伸ばして）', 34], ['体重をかけて上げる（ひざを曲げて）', 40, reference('hall')], ['つま先を下げる', ROM.plantar, nasa], ['足裏を内へ', 30], ['足裏を外へ', 20], ['つま先を内へ', 20], ['つま先を外へ', 10]], sure: 'guess', from: ['nasa', 'hall', 'digiovanni', 'chan'], note: '非荷重の背屈は膝の角度で分けた研究（DiGiovanni 対照34人）を優先し、13.1°は丸め、22.3°は控えめに20°としました。20°はNASAの男女の上側の値を超えます。荷重時はHall 50人の39°を約40°としました。ひざを伸ばすと腓腹筋が先に止めます。体重をかけた34°は、ひざを曲げた40°から、400人で測った差の6°を引いた推定です。つま先の内外は、ひざを曲げると、すねが回る分として20°ずつ足しています（推定）。' },
  fingers: { name: '握るときの手の指', rows: Object.entries({ MP: FINGER_ENDS.mp, PIP: FINGER_ENDS.pip, DIP: FINGER_ENDS.dip, 親指MP: FINGER_ENDS.thumb.mp, 親指IP: FINGER_ENDS.thumb.ip }).flatMap(([joint, [lo, hi]]) => [[joint + ' 伸展', Math.abs(lo)], [joint + ' 屈曲', hi]]), sure: 'guess', from: ['franko', 'knutson'], note: '握りこぶしと球・棒・バットの試算を10°刻みで外側に丸めた探索範囲です。親指の向かい合わせや指の開きも推定です。' },
  tread: { name: '立っている足', rows: [['足裏を外へ（かかとの傾き）', 10], ['足裏を内へ（かかとの傾き）', 10]], sure: 'guess', from: ['khamis', 'pinto'], note: 'かかとが外へ1°傾くごとに、すねが0.75°、太ももが0.55°内へ回り、骨盤が0.17°前傾します（両足で立ったときの平均。個人差は大きく、動きがほとんど伝わらない人もいます）。片足だけなら骨盤はその側へも傾きます。内へ傾けたときの動きは、同じ割合で逆になるとした推定です。測定は約7°までで、10°という端と、土踏まずの下がり方（1°で0.35mm）も推定です。' },
  toes: { name: '足の指', rows: [['反らす', 60], ['曲げる', 35]], sure: 'guess', from: ['nawoczenski', 'michelson', 'sichting'], note: '親指のつま先立ち平均58°（33人）を目安に、5本まとめた端を推定しました。反らすと足底腱膜が引かれ、土踏まずが上がります。測定は約30°までで、その先は半分の割合とした推定です。足首を上げた姿勢では、長母趾屈筋が張って反りにくくなります。角度は推定です。' }
}

const along = (t, x) => { let i = 1; while (i < t.length - 1 && x > t[i][0]) i++; const [a, b] = [t[i - 1], t[i]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1) }
// Shoulder. The arm's height is measured from hanging (0) to overhead (180); its heading from sideways (0) to forwards (90), further = across the
// body, negative = behind. For each height: how far back and how far across it goes.
const BACK = [[0, -180], [12, -180], [20, -100], [ROM.shoulderBack, -90], [90, -30], [164, -30], [168, -42], [170, -53], [172, -88], [173, -180]], ACROSS = [[0, 180], [12, 180], [20, 135], [150, 135], [172, 180]]
// Below level keep the original zero and ends. Above it blend to a frame based at the TOP, where heading is undefined.
// With the elbow bent, zero there points inwards and 10 degrees back. Centre the last 100 degrees at +35 (estimated).
export const OVERHEAD_TURN = 35
const OVERHEAD_ZERO = 100, outer = OVERHEAD_TURN + 50, inner = 50 - OVERHEAD_TURN
const OUT_FRONT = [[0, 60], [90, 0], [150, outer]], IN_FRONT = [[0, 80], [90, 140], [150, 25], [180, inner]]
const OUT = [[0, 60], [90, 90], [150, outer]], IN = [[0, 80], [90, 70], [150, 25], [180, inner]]
const UP = new V(0, 1, 0), OVER = new Q(0, 0, 1, 0) // sideways raise through 180

// Hip by its bend (counted from the trunk): how far it opens and closes, how far it turns out and in. Turning at 0 and 90: Han 2015; opening at 0: NASA range.
// The rest is drawn after van Arkel 2015: widest at 60 to 90, narrow at both ends, towards inwards when stretched and towards outwards when bent.
const HIP_OPEN = [[-ROM.hipBack, 35], [0, 45], [60, 60], [90, 60], [125, 45]], HIP_CLOSE = [[-ROM.hipBack, 12], [0, 20], [60, 25], [90, 25], [125, 15]]
const HIP_OUT = [[-ROM.hipBack, 30], [0, 51], [90, 43], [125, 40]], HIP_IN = [[-ROM.hipBack, 38], [0, 47], [90, 43], [125, 20]]
/** [closing, opening] of a hip bent by `bend`. */
export const hipSide = bend => [along(HIP_CLOSE, bend), along(HIP_OPEN, bend)]
/** [inwards, outwards]: how far it turns, bent by `bend` and opened by `side`. Wide open or crossed over, less is left (amount drawn). */
export const hipTurn = (bend, side) => {
  const [close, open] = hipSide(bend), x = Math.min(1, side > 0 ? side / open : -side / close) ** 2, [a, b] = side > 0 ? [.5, .25] : [.45, .45]
  return [along(HIP_IN, bend) * (1 - a * x), along(HIP_OUT, bend) * (1 - b * x)]
}
/** Order of the neck's angles: bent, leaned, then turned about the neck itself, as the flexion-rotation test does it. The trunk turns about the upright (YXZ). */
export const NOD = 'XZY'
/** The hip as it is measured: bent, then opened, then turned about the thigh itself (degrees). Turned = 0 with the thigh forwards and wide open: the shin still
 *  hangs straight down. `split` would call that same position turned by as much as the leg is opened. */
export const hipOf = (q, k) => { const e = new Euler().setFromQuaternion(q, 'XZY'); return [-e.x / D, k * e.z / D, k * e.y / D] }
export const hipAt = (bend, side, turned, k) => new Q().setFromEuler(new Euler(-bend * D, k * turned * D, k * side * D, 'XZY'))
/** [inwards, outwards]: how far the arm turns at this height and heading. */
export const armTurn = (up, head) => { const w = clamp(head / 90, 0, 1), mix = (a, b) => along(a, up) * (1 - w) + along(b, up) * w; return [mix(IN, IN_FRONT), mix(OUT, OUT_FRONT)] }

/** Bend of a hinge (elbow, knee) in degrees, also beyond 90. */
export const bendOf = q => { const a = 2 * Math.atan2(q.x, q.w) / D; return a > 180 ? a - 360 : a < -180 ? a + 360 : a }
const turn = (x, y, z, order = 'YXZ') => new Q().setFromEuler(new Euler(x * D, y * D, z * D, order))
/** Splits a limb's rotation into where it points and how far it is turned about itself (degrees, about +Y). */
export function split(q) {
  const dir = DOWN.clone().applyQuaternion(q), swing = new Q().setFromUnitVectors(DOWN, dir), t = swing.invert().multiply(q)
  let a = 2 * Math.atan2(t.y, t.w) / D; if (a > 180) a -= 360; if (a < -180) a += 360
  return { dir, turned: a }
}
export const join = (dir, turned) => new Q().setFromUnitVectors(DOWN, dir).multiply(new Q().setFromAxisAngle(new V(0, 1, 0), turned * D))

// At the top, raising along heading h has already turned the forearm by 2h. Unwind that while heading is still defined.
// Transport the same overhead frame down to every direction in the upper cap, including across the pole.
function armZero(dir, up, head, k) {
  if (up >= 150) return new Q().setFromUnitVectors(UP, dir).multiply(OVER).multiply(turn(0, k * OVERHEAD_ZERO, 0))
  return join(dir, k * (OVERHEAD_ZERO - 2 * head) * Math.max(0, (up - 90) / 60))
}
const height = dir => Math.atan2(Math.hypot(dir.x, dir.z), -dir.y) / D
const heading = (dir, k) => Math.atan2(dir.z, k * dir.x) / D
/** Shoulder rotation relative to the chest, positive outwards on either side. No change to PoseFrame or split/join. */
export function armOf(q, k) {
  const dir = DOWN.clone().applyQuaternion(q), up = height(dir), head = heading(dir, k)
  const t = armZero(dir, up, head, k).invert().multiply(q)
  // q and -q denote the same arm. Avoid a spurious negative zero at the front, where the outer end is zero.
  const sign = t.w < 0 ? -1 : 1
  const turned = 2 * Math.atan2(k * sign * t.y, sign * t.w) / D
  return { dir, up, head, turned: Math.abs(turned) < 1e-10 ? 0 : turned }
}
export const armAt = (dir, turned, k) => armZero(dir, height(dir), heading(dir, k), k).multiply(turn(0, k * turned, 0))

export const armHeading = (up, plane) => along(plane === 'back' ? BACK : ACROSS, up)

/** How high the arm goes at this heading (degrees, 0 sideways, 90 forwards), starting from the height it has now. */
export function armTop(head, up, high) {
  // going up, the arm may drift a little to the side
  const ease = head > -45 && head < 135 ? 25 : 0, fits = e => head + ease >= along(BACK, e) && head - ease <= along(ACROSS, e); let e = Math.min(up, high)
  while (e < high && fits(e + 1)) e++
  return Math.min(e, high)
}
const NAMES = { head: '首', chest: '胴体', upperArm: '肩', foreArm: 'ひじ', hand: '手首', thigh: '股関節', shin: 'ひざ', foot: '足首', toes: '足の指' }
/** How far a thigh bends against the pelvis; `cap` counts from the trunk, with the pelvis' share, as 125 does. `by` = the muscles (muscle.js): the hamstrings stop it
 *  before the joint does if the knee is straight. */
export const hipTop = (by, knee, tilt, cap = Infinity) => Math.max(0, Math.min(125 - tilt, by.hipTop(knee), cap - tilt))
/** How far it goes back: the rectus femoris stops it if the knee is bent far. */
export const hipBack = (by, knee) => Math.min(ROM.hipBack, by.hipBack(knee))
/** Both ends of the knee. The end of the joint itself, or before it the muscles that cross the hip as well; `hip` is left out if the hip moves too. */
export const kneeEnds = (by, { hip, loaded, cap = Infinity }) => { const most = Math.min(loaded ? 150 : ROM.knee, cap, hip === undefined ? 150 : by.kneeMost(hip)); return [Math.min(most, hip === undefined ? -ROM.kneeExtension : by.kneeLeast(hip)), most] }
/** Brings one joint inside its limits. `knee` = bend of the knee on that side, `loaded` = the foot stands on the floor.
 *  `tilt` = what the pelvis already adds to a raised leg, `high` = how far the arm goes up with the back as it is.
 *  `give` = how far a tilted heel has turned the leg inwards over the foot: the foot may point outwards by as much more.
 *  Set by the user: `lock` = the joint stays at this rotation, `cap` = its main movement ends here (degrees), `part` = only this part of the trunk moves,
 *  as { share: [bending forwards, back, turning, leaning], held: what the other part keeps }.
 *  `by` = the muscles that cross two joints, `hip` = bend of the hip for the knee, `most` = asks how far the triceps lets the elbow bend.
 *  Returns the rotation and what was in the way, as [joint, movement, degrees]. */
export function within(joint, q, { knee = 0, loaded = false, tilt = 0, high = 180, by, hip, ankle = 0, give = 0, most, lock, cap = Infinity, part } = {}) {
  const k = /R$/.test(joint) ? -1 : 1, j = joint.replace(/[LR]$/, ''), hits = []
  if (lock) return { q: lock.clone(), hits: q.angleTo(lock) > .3 * D ? [[NAMES[j] ?? '', '固定', null]] : [] }
  const cut = (v, lo, hi, name, less, more) => { const c = clamp(v, lo, hi); if (Math.abs(c - v) > .3) hits.push([name, v > hi ? more : less, Math.round(Math.abs(v > hi ? hi : lo))]); return c }
  const box = (name, x, y, z) => { const e = new Euler().setFromQuaternion(q, 'YXZ'); return turn(cut(e.x / D, ...x.slice(0, 2), name, ...x.slice(2)), k * cut(k * e.y / D, ...y.slice(0, 2), name, ...y.slice(2)), k * cut(k * e.z / D, ...z.slice(0, 2), name, ...z.slice(2))) }
  // the spine has less left for turning when it is bent to its end, and less for side bending when it is turned
  const spine = (name, fore, back, twist, side, loss, lossBack, leans) => {
    const order = j === 'head' ? NOD : 'YXZ', e = new Euler().setFromQuaternion(q, order), [hx, hy, hz] = part?.held ?? [0, 0, 0], g = part?.share ?? [1, 1, 1, 1]; fore *= g[0]; back *= g[1]; twist *= g[2]; side *= g[3]
    const x = cut(e.x / D - hx, -back, fore, name, '後ろに反らす', '前に曲げる'), f = (x / (x > 0 ? fore : back)) ** 2
    const most = twist * (1 - (x > 0 ? loss : lossBack) * f), y = cut(e.y / D - hy, -most, most, f > .1 ? name + '（曲げた姿勢）' : name, 'ひねる', 'ひねる'), t = (y / most) ** 2, lean = side * (1 - .3 * f) * leans(Math.sqrt(t))
    return turn(x + hx, y + hy, cut(e.z / D - hz, -lean, lean, f + t > .1 ? name + '（組み合わせ）' : name, '横に曲げる', '横に曲げる') + hz, order)
  }
  let out
  if (j === 'pelvis') return { q, hits }
  if (j === 'head') out = spine('首', 60, ROM.neckBack, ROM.neckTurn, 50, 1 - 45 / ROM.neckTurn, .25, t => 1 - .45 * clamp((t * ROM.neckTurn - 38) / (ROM.neckTurn - 38), 0, 1))
  else if (j === 'chest') out = spine('胴体', 45, 30, 40, 50, .35, .1, t => Math.sqrt(1 - .5 * t * t))
  else if (j === 'foreArm') out = turn(cut(bendOf(q), -Math.min(145, cap, bendOf(q) < -100 && most ? most() : 145), 5, 'ひじ', '曲げる', '伸ばす'), 0, 0)
  else if (j === 'shin') out = turn(cut(bendOf(q), ...kneeEnds(by, { hip, loaded, cap }), 'ひざ', '伸ばす', '曲げる'), 0, 0)
  else if (j === 'hand') out = box('手首', [-25, ROM.ulna, '親指側へ', '小指側へ'], [-90, 90, '手のひらを返す', '手のひらを返す'], [-90, 70, '手のひら側へ', '手の甲側へ'])
  else if (j === 'toes') out = box('足の指', [-Math.max(-35, Math.min(60, by.toeUp(ankle, loaded))), 35, '反らす', '曲げる'], [0, 0, 'ねじる', 'ねじる'], [0, 0, '横に曲げる', '横に曲げる'])
  else if (j === 'foot') {
    const bent = clamp(knee / 30, 0, 1)
    out = box('足首', [-Math.min(loaded ? 40 : 20, by.ankleUp(knee, loaded), cap), ROM.plantar, 'つま先を上げる', 'つま先を下げる'], [-20 - 20 * bent + Math.min(0, give), 10 + 20 * bent + Math.max(0, give), 'つま先を内へ', 'つま先を外へ'], [-30, 20, '足裏を内へ', '足裏を外へ'])
  } else if (j === 'thigh') {
    const [flex, side, turned] = hipOf(q, k), f = cut(flex, -hipBack(by, knee), hipTop(by, knee, tilt, cap), '股関節', '後ろに引く', '曲げる')
    for (const h of hits) if (h[1] === '曲げる') h[2] += Math.round(tilt) // said as it is measured, from the trunk
    const [close, open] = hipSide(f + tilt), a = cut(side, -close, open, '股関節', '内に寄せる', '外に開く'), [inwards, outwards] = hipTurn(f + tilt, a)
    out = hipAt(f, a, cut(turned, -inwards, outwards, '股関節（この姿勢）', '内に回す', '外に回す'), k)
  } else {
    high = Math.min(high, cap)
    const { dir, turned, up, head } = armOf(q, k)
    let u = up, h = head
    const nearest = e => { // the closest allowed heading at height e, and how far from the wanted direction it is
      const lo = along(BACK, e), hi = along(ACROSS, e); let g = head
      if (g < lo || g > hi) { const far = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d) }; g = far(g, lo) < far(g, hi) ? lo : hi }
      return [Math.cos(up * D) * Math.cos(e * D) + Math.sin(up * D) * Math.sin(e * D) * Math.cos((g - head) * D), g]
    }
    if (up > high + 1e-8 || Math.abs(nearest(up)[1] - head) > 1e-8) {
      let best = -2; const look = e => { if (e < 0 || e > high) return; const [c, g] = nearest(e); if (c > best) { best = c; u = e; h = g } }
      for (let e = 0; e <= high; e += 6) look(e); look(high)
      for (let w = 3; w > .02; w /= 2) { const c = u; look(c - w); look(c + w) }
      if (Math.acos(clamp(best, -1, 1)) / D > .3) hits.push(up > high && u > high - 1 ? ['肩', high < 175 && cap > high ? '上げる（この姿勢）' : '上げる', Math.round(high)] : ['肩', head < 0 && head > -180 && Math.abs(h) < 101 ? '後ろに引く' : '内へ寄せる', null])
    }
    // Carry the elbow along the shortest arc if the direction itself had to change.
    let at = q, angle = turned
    if (u !== up || h !== head) {
      const to = new V(k * Math.sin(u * D) * Math.cos(h * D), -Math.cos(u * D), Math.sin(u * D) * Math.sin(h * D))
      at = new Q().setFromUnitVectors(dir, to).multiply(q); angle = armOf(at, k).turned
    }
    const [inwards, outwards] = armTurn(u, h), t = cut(angle, -inwards, outwards, u > 30 ? '肩（この姿勢）' : '肩', '内に回す', '外に回す')
    out = t === angle ? at.clone() : at.clone().multiply(turn(0, k * (t - angle), 0))
  }
  return { q: out, hits }
}
// Total changes from the hanging arm, including the rise and retraction that follow the arm.
export const COLLAR = { up: 25, back: 29 }
// Blend into the end over the last few degrees with a quadratic tangent at both ends (estimated).
export function easeEnd(x, end, width = 2) {
  if (x <= end - width) return x
  if (x >= end + width) return end
  return end - (end + width - x) ** 2 / (4 * width)
}
/** [up, forwards] in degrees. The basic range applies even with limits off.
 *  With limits on, allow for the rib fit: estimated extra lift with a stiff shoulder
 *  and 30% more rise per degree of shrug at full blade rotation. */
export function girdleWithin([up, fore], blade, more = 0, share = 0) {
  up = clamp(up, -10, 20); fore = clamp(fore, -20, 20)
  if (blade) {
    const room = (COLLAR.up - blade.lift - more * .6) / (1 + .3 * share)
    if (up > 0) up = room <= 0 ? 0 : easeEnd(up, room, Math.min(2, room))
    if (fore < 0) fore = -easeEnd(-fore, COLLAR.back - blade.back)
  }
  return [up, fore]
}
/** Degrees by which a joint is outside its limits. */
export const excess = (joint, q, state) => q.angleTo(within(joint, q, state).q) / D
