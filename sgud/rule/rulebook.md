# 規則帳本

本檔為套件設計與開發階段之規則帳本,為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.

## 索引

| 規則 | 一句話 | 狀態 |
|---|---|---|
| R-EM-01 | 最近中心距離只有一份實作,e-means與Lloyd對照組共用 | 已套 |
| R-EM-02 | e-means之演算法常數、縮放律、復活與收尾忠於論文與參考實作 | 已套 |
| R-EM-03 | `mode: 'e-means'` 回傳形狀與k-means一致,既有mode行為逐位不變 | 已套 |
| R-EM-04 | e-means之輸入檢測依跨套件規格(K3、K4、K6、V19、V20) | 已套(`parseOpt` 之 `opt.debug` 警告已隨 `getOptReader` 具備,公開API未轉傳,見R-OPT-01與已知限制) |
| R-EM-05 | e-means與其對照組只用CPU、單執行緒、純JavaScript | 已套 |
| R-EM-06 | 評測須把演算法與實作效率分開,評測腳本不進npm測試 | 已套 |
| R-EM-07 | 移植Faiss(MIT)之程式須保留原版權與授權文字 | 已套 |
| R-EM-08 | e-means之初始化選項 `init`('random'預設/'k-means++'), 貪婪k-means++只有一份實作 | 已套(預設是否改為k-means++待裁示) |
| R-OPT-01 | 全部入口之opt(本身之狀態與各鍵)一律經wsemi `getOptReader` 讀取(規格V4丙、V11),不自寫判型; `kNumber`、`seed` 為K3例外(`rd.strict`); 有嚴格鍵之入口對非一般物件之opt拒收,無嚴格鍵者視為未給 | 已套(2026-12-02 第795項最末輪; 評測對照組 `lloyd` 刻意不套) |

## R-EM-01 最近中心距離之單一擁有者

- **規則**: `(點, 中心)` 之距離評估與最近中心指派只在 `src/WClusterNearest.mjs` 之 `assignNearest` 實作; e-means(`src/WEmeans.mjs`)、Lloyd對照組(`src/WClusterLloyd.mjs`)、`src/WClusterMat.mjs` 之 `kEmeans`(補指派)皆呼叫它. 新增之演算法不得另寫距離迴圈. 距離計算次數以 `stats.dist`(累加 `nRows*k`)計,貪婪k-means++之初始化距離一併計入.
- **盤點指令**: `git grep --no-index -n "assignNearest" -- src` 應只在上列檔案出現(`--no-index` 使尚未提交之新檔亦被掃描); `git grep --no-index -nE "for \(let t = 0; t < d; t\+\+\)" -- src/WEmeans.mjs src/WClusterLloyd.mjs` 之命中須為「更新中心、累加、抽樣」而非最近中心搜尋(貪婪k-means++之 `initKMeansPP`(R-EM-08, 位於 `src/WClusterUtil.mjs`)內單一候選對全部點之距離為k-means++抽樣之一部分,不經 `assignNearest`,屬計入 `stats.dist` 之例外).
- **站點全集**: `WEmeans.mjs`(批次指派)、`WClusterLloyd.mjs`(每次走訪指派)、`WClusterMat.mjs`(`nEpochs<1` 時未被走訪之列補指派).
- **判準**: 已套 3/3. 同分取較小之群編號(測試 `assignNearest 同距離時取群編號較小者`).
- **精度限制**: 最近中心以 `|c|^2 - 2x·c` 比較(與Faiss同法),資料偏移量遠大於分散度時(如座標1e8而群間距1)有效位數被抵銷而選錯. 故 `kEmeans` 於分群前以 `centerColumns` 將各維置中(平移不改變點間距離); 直接呼叫 `emeans`/`assignNearest` 之內部呼叫者(評測、測試)須自行確保資料已置中或偏移不大.
- **測試**: `test/unit-eMeans.test.mjs` 之「e-means: 共用最近中心核心」、「資料偏移量遠大於分散度時結果不變(置中)」.

## R-EM-02 e-means忠於論文與參考實作

- **依據**: Bessa et al., "e-means: outperforming k-means (in one-tenth the epochs)", arXiv:2611.09501(演算法1、式2~7、附錄H); Faiss `contrib/e_means`(`e_means.py`、`base.py`,對照之commit `c8f2838`).
- **規則**: 常數與公式須與下表一致(測試 `常數依論文與參考實作`、`stepLaw`、`resolveRecipe`、`scheduledAlpha`、`epochRows`、`applyEma`、`splitClusters` 以獨立算式或手算值斷言):

| 項目 | 值/式 | 論文 | 參考實作 | 本庫 |
|---|---|---|---|---|
| 餘弦步長 | `alpha(t) = alpha0*(0.1 + 0.9*0.5*(1+cos(pi*t/M)))` | 式5 | `base.py:174-178` | `WEmeans.mjs scheduledAlpha` |
| 初始質量 | `1e-10` | 演算法1第3列 | `2^-16`(`base.py:25`, FP32) | `INIT_USAGE`(Float64故取論文值) |
| 復活週期/門檻 | 每5次更新;`N_j < 0.1*mean(N)` | 3.1節 | `base.py:21,31` | `CHECK_UNUSED_EVERY`、`UNUSED_THRESHOLD` |
| 復活delta | `1e-4`,座標偶數位 `(1-d)`、奇數位 `(1+d)` | 附錄H式8 | `e_means.py:284-300`、`base.py:28` | `WClusterUtil.mjs splitClusters` |
| d<=2預設不復活 | `NO_REVIVAL_MAX_D=2` | 無 | `base.py:38` | `resolveRecipe` |
| 批次律 | `B=round2(c*k^bk*n^bn*T^bT)`,係數 `(0.035134, 0.134749, 0.876473, 0.813344)`,quality為1/8係數,throughput上限 `round2(n/2)`、quality上限 `floor(n/2)` | 式7、表2 | `base.py:54-57,133-153` | `BATCH_LAWS`、`resolveRecipe` |
| 批次律auto | `d<=16` 用quality,否則throughput | 無 | `base.py:46,89-99` | `resolveBatchLaw` |
| 步長律 | `alpha0=clamp(0.8244*k^-0.4617*B^0.9003*n^-0.4498*T^-0.1057, 1e-4, 1)` | 式6、表2 | `base.py:64,76-86` | `stepLaw` |
| 走訪列數 | `[n]*(whole-1) + [round(frac*n)] + [n]`(ties-to-even) | 無 | `base.py:156-166` | `epochRows` |
| 收尾 | 最後一個走訪之指派平均;未被指派之群維持EMA位置 | 演算法1第12列 | `e_means.py:531-564` | `emeans` 收尾段 |

- **與參考實作之差異**(對論文: 初始質量取論文之1e-10,其餘與論文之式一致; 對參考實作: 見下): Float64且初始質量1e-10(參考實作為FP32與2^-16,首批權重因此不同,數值差異小); mulberry32亂數(逐位結果不同,同seed可重現),復活用之亂數流種子為 `epochSeed(seed, 0x5eed)`(參考實作為 `RandomState(seed)`); 距離核心為共用之單執行緒核心(參考實作用faiss.knn); 不含spherical/max_points_per_centroid/量化/IVF/分散式/GPU/論文3.2節之慢速EMA(參考 `e_means.py` 亦未實作慢速EMA); 每批次僅更新被指派之群之中心範數與批次統計(與逐批次重算全部範數在數學上等價,分裂後全量重算); API層(`kEmeans`)另對 `nEpochs<1` 時未走訪之列依最終中心補指派(參考實作回傳-1),且資料先置中.
- **盤點指令**: `node node_modules/mocha/bin/mocha.js test/unit-eMeans.test.mjs --no-parallel`; 變異證明(單點變異83項,須全部被殺; 並含 `test/unit-optRead.test.mjs`): `node test/tools/mutate-eMeans.mjs`(結果見 `test/_tmp/mut-eMeans/result.tsv`; 源碼改動使變異片段不再唯一時顯示SKIP,須同步更新該工具之變異表; 子行程無mocha摘要行者顯示UNDECIDED,不算被殺,須重跑該項).
- **尾批與更新次數**: 總更新次數 `M = Σ ceil(各走訪列數/B)`(保留尾批,與參考實作 `tail_policy: keep` 相同),與論文文字 `T*floor(n/B)` 在n不能被B整除時不同.
- **判準**: 已套.

## R-EM-03 API形狀與既有行為

- **規則**: `WCluster.cluster(data, { mode: 'e-means', ... })` 回傳 `{ keys, ginds, gmat, gltdt }`,`ginds` 依群編號由小到大、空群不輸出、群內index遞增(與 `kMeans` 一致); 各群中心為該群成員之平均(最後走訪之標籤與收尾中心一致); `seed` 給定則可重現. `mode: 'k-means'`、`'k-medoids'` 之程式路徑只允許「新增分支」,不得改既有分支(`WClusterMat.mjs` 之 `kMeans`/`kMedoids`、`WClusterCore.mjs` 既有欄位). **修訂(2026-12-02,第795項;使用者授權之主控裁定,原則14不留相容)**: 既有mode之opt讀取全面改經 `getOptReader`(R-OPT-01): `WClusterCore.mjs` 之共用鍵(`mode`、`usePCA`、`nCompNIPALS`、`funDist`、`useMethod`)之判準逐字沿用(改以 `rd(鍵, 預設, 檢測, 描述, 預設描述)` 表達),`kNumber`、`seed` 改為K3例外(給了而無效即拒); 非一般物件之opt由「共用鍵照讀」改為拒收. 有效輸入之輸出逐位不變(新舊對拍,見R-OPT-01).
- **站點全集**: `WClusterCore.mjs`(轉傳e-means之opt鍵)、`WClusterMat.mjs`(`kEmeans`、mode白名單)、`WCluster.mjs`(JSDoc).
- **盤點指令**: `git diff -- src/WClusterCore.mjs src/WClusterMat.mjs`(第795項起不再只有新增行: `WClusterCore.mjs` 之opt讀取全改為 `rd`/`rd.strict`/`rd.read`,`WClusterMat.mjs` 之 `kEmeans` 去除 `kNumberRaw` 與自有之 `seed` 檢測、改取 `Math.min(kNumber, n)`;見R-OPT-01); `node node_modules/mocha/bin/mocha.js test/kMeans.test.mjs test/kMedoids-simple.test.mjs test/kMedoids-large.test.mjs test/kMedoids-large-suggest.test.mjs test/PCA.test.mjs --no-parallel`(既有測試須維持原樣全綠).
- **測試**: `test/unit-eMeans.test.mjs` 之「WCluster.cluster mode=e-means(API)」.

## R-EM-04 輸入檢測(跨套件規格 `輸入參數之檢測機制`)

- **規則**:
  - 資料為必須參數: e-means路徑之 `flattenMat` 要求非空陣列之等長陣列列(形狀先於配置記憶體檢測),每個元素為有效數字(數字或數字字串,以wsemi `isenum` 判定,轉換後之值才使用,K4)且絕對值不大於1e100(使平方、內積與各群之和不溢位),標記字串、`null`、布林、`NaN`、`Infinity`、BigInt皆拒收; 訊息為 `invalid data[i][j]: must be a valid number` 等,只帶位置與期望種類,不帶輸入值(V19、V20). 既有之 `data is not eff. array` 訊息維持(既有測試).
  - opt本身須為一般物件(原型為 `Object.prototype` 或 `null`,含他realm之 `Object.prototype`); `undefined`、`null` 視為未給. 非一般物件(Date、包裝物件、類別實例、繼承自他物件者、陣列、函數、原始值、已撤銷之物件或函數Proxy、`getPrototypeOf` 陷阱拋錯之Proxy; `getOptReader` 判為 `'invalid'`、`'unreadable'`)者: 本庫有K3例外之嚴格鍵(`seed`、`kNumber`),故有嚴格鍵之入口(`parseOpt`/`resolveRecipe`/`emeans`、`WCluster.cluster`)**拒收**(`invalid opt: must be a readable object`,V4丙),無嚴格鍵之入口(`WCluster.PCA`)整份視為未給(逐入口之判定見R-OPT-01站點表). 讀取與判定一律經wsemi `getOptReader`(單一擁有者,不自寫; 2026-12-02 起取代 `isPlainObj` 閘門): `WEmeans.mjs` 之 `parseOpt` 以 `rd`/`rd.strict` 逐鍵讀取(只讀自有屬性、每鍵一次; 一般之鍵讀取拋錯者視為未給,檢測沿用 `isenum`/`iseint`/白名單,檢測後以 `Number(v)` 轉換使用,K4; `seed` 為嚴格鍵); `WClusterCore.mjs` 僅 `mode` 為 `'e-means'` 時才以 `rd.read` 讀取e-means專屬之opt鍵(既有mode不讀),並以 `rd.debug`、`rd.funLog` 轉傳 `opt.debug`、`opt.funLog` 給 `parseOpt`.
  - opt鍵(`nEpochs`、`batchSize`、`alpha0`、`batchLaw`、`unusedThreshold`、`init`(R-EM-08)): 未給或非預期之輸入(含超出範圍、BigInt、3.7、'0x3'、包裝物件)視為未給,改用預設,不報錯(K3); 數字字串轉換後使用(K4).
  - **K3例外之鍵(2026-12-02 第795項,主控裁定,規格§11〈決定可重現性之opt比照〉〈決定資料口徑之opt比照〉)**: `seed`(決定可重現性,給了無效值而改為隨機初始化會使使用端誤以為可重現)與 `kNumber`(決定分群數,超範圍改用2會靜默改變結果)給了而無效即拒,訊息固定且不回顯值(V19、V20): `invalid opt.seed: must be a safe integer`、`invalid opt.kNumber: must be an integer from 1 to the number of data rows`; `undefined`、`null` 視為未給(取預設); 讀取拋錯(存取器拋錯)亦拒; 數字字串轉換後使用(K4). 讀取一律以 `rd.strict`. 檢測於 `WClusterCore`(公開入口)與 `parseOpt`(`seed`)之入口,先於任何分群計算.
  - 範圍: `nEpochs` 於 (0,1000]; `batchSize` 正整數; `alpha0` 於 (0,1]; `unusedThreshold` >= 0; `seed` 安全整數; `kNumber` 為1至n(數據列數)之整數,未給取預設2(資料僅1列時為1,以n為上限).
  - 不屬e-means範疇之既有前處理(`usePCA` 預設為true之PCA、`nCompNIPALS` 轉換、物件列之欄位篩選 `getEffKeys`)沿用既有行為,其輸入檢測不在本規則內(e-means路徑之完整檢測須 `usePCA: false`).
- **盤點指令**: `git grep --no-index -nE "isenum|iseint" -- src` 應只出現在 `WClusterCore.mjs`(`kNumber`、`seed`)、`WEmeans.mjs`(opt)、`WClusterUtil.mjs`(`flattenMat`); 不得自寫等價之數字檢測. `git grep --no-index -nE "isPlainObj|plainKind|Object\.getPrototypeOf" -- src` 應為空(opt之判型一律經 `getOptReader`,不得有自寫之原型判定,亦不再有 `isPlainObj`).
- **測試**: `K3: opt鍵給了非預期之輸入`、`K4`、`V19/V20` 各案; `V4: opt為他realm之一般物件、包裝一般物件之Proxy時照常讀取其鍵`、`V4丙/K3例外: 有嚴格鍵(seed)之入口(parseOpt、resolveRecipe、emeans)對非一般物件之opt…拒收`、`K3例外: opt.seed給了而無效即拒…`、`V4/V11: parseOpt只讀opt之自有屬性…`、`K3 opt.debug: parseOpt之鍵給了非預期之輸入…`; API: `K3例外: kNumber給了而非1至n之整數…即拒…`、`V4丙: cluster有嚴格鍵…拒收`、`V4: opt為他realm之一般物件時e-means專屬選項照常生效`、`V4/V11: mode為e-means時e-means專屬選項只讀opt之自有屬性…`; 公開入口全部見 `test/unit-optRead.test.mjs`(R-OPT-01); 變異見R-OPT-01.

## R-EM-05 只用CPU、單執行緒、純JavaScript

- **規則**: `src/WEmeans.mjs`、`src/WClusterNearest.mjs`、`src/WClusterLloyd.mjs`、`src/WClusterUtil.mjs` 不得使用GPU、WebGPU、WebGL、WebAssembly、Worker、原生擴充; 評測之主比較一律單執行緒.
- **盤點指令**: `git grep --no-index -nEi "webgpu|webgl|WebAssembly|worker_threads|new Worker|child_process" -- src/WEmeans.mjs src/WClusterNearest.mjs src/WClusterLloyd.mjs src/WClusterUtil.mjs` 應為空(`--no-index` 使尚未提交之新檔亦被掃描).
- **判準**: 已套(盤點為空).

## R-EM-06 評測規範

- **規則**: 評測腳本在 `toolg/evalEmeans/`(`evalData.mjs`資料、`evalRun.mjs`執行器、`evalReport.mjs`彙整、`evalMemory.mjs`記憶體),不進npm測試(`test/` 只放單元測試); 對照組A與e-means共用核心、同一組初始中心、同一個復活函數; 指標: 訓練與另抽測試集之精確MSE、走訪次數、距離計算次數、CPU與牆鐘時間、記憶體; 多組seed(>=5)報平均與標準差; 評估指派不計入預算與耗時; 合成資料各欄各筆之值由亂數產生而相異; 結論須回答「改善來自演算法或硬體」並照實寫不成立之處.
- **重跑指令**: `node --expose-gc toolg/evalEmeans/evalRun.mjs <設定名>`(設定名見 `evalConfigs.mjs` 之 `CONFIGS`; 長時間執行請以低優先序,執行期間不要同時跑其他測試以免影響計時),全部完成後 `node toolg/evalEmeans/evalReport.mjs` 重產 `REPORT.md`(結論段手寫於 `toolg/evalEmeans/conclusion.md`). 初始化比較(R-EM-08): `node --expose-gc toolg/evalEmeans/evalInit.mjs <設定名>`(大資料, 結果 `results/init-<設定名>.json`)與 `node toolg/evalEmeans/evalInitSmall.mjs`(小資料多seed, 結果 `results/init-small.json`), 彙整由 `evalInitReport.mjs`(被 `evalReport.mjs` 呼叫)依事先定之判準計算判定.
- **判準**: 已套.

## R-EM-07 第三方授權

- **規則**: `src/WEmeans.mjs` 為Faiss `contrib/e_means`(MIT)之JavaScript移植,檔頭須保留原版權聲明與MIT授權全文; README須有同樣聲明.
- **盤點指令**: `rg -n "Meta Platforms, Inc|MIT License" src/WEmeans.mjs README.md` 兩檔皆須命中.
- **判準**: 已套.

## R-EM-08 e-means之初始化選項 `init`

- **規則**: `opt.init` 為 `'random'`(預設, 論文作法: 不放回隨機取k列, `initRows(n,k,seed)`)或 `'k-means++'`(貪婪k-means++, 本庫新增, 非論文作法); 其餘值(含 `'kmeans++'`、大小寫不同、前後空白、非字串)依K3視為未給而取 `'random'`. 優先序: `initCentroids` > `initRows` > `init`(給了前兩者即不做k-means++且不計其距離). 貪婪k-means++只有一份實作 `src/WClusterUtil.mjs` 之 `initKMeansPP`(Lloyd對照組 `opt.init: 'kmeans++'` 與e-means之 `'k-means++'` 共用, 同seed同結果; `WClusterLloyd.mjs` 自Util匯入並再匯出, 供既有匯入路徑); 其距離計算次數(`n + (k-1)*n*(2+floor(ln k))`)累加於 `stats.dist`. 預設(未給或 `'random'`)之行為與輸出逐位不變. `init` 只由 `WClusterCore` 於 `mode === 'e-means'` 時讀取, 既有mode不讀.
- **預設不改之依據**: 評測(2026-11-17, `toolg/evalEmeans/REPORT.md`〈e-means之初始化〉)顯示 k-means++ 使 e-means 之CPU加速(對Lloyd@25)由約4~20倍降為約1.2~1.5倍(含初始化之CPU時間為Lloyd(隨機)@25之0.65~0.85倍; 距離計算次數0.34~0.48倍), 且僅在群分離明顯之資料有益(大資料6組分離型中4組顯著, 小資料局部解比例31%->0%等), 無結構與重疊資料無差異; 是否改預設為 `'k-means++'` 由使用者裁示, 未裁示前不改.
- **站點全集**: `WEmeans.mjs`(`INIT_NAMES`、`parseOpt`、`resolveRecipe`、`emeans` 之初始中心分支)、`WClusterUtil.mjs`(`initKMeansPP`)、`WClusterLloyd.mjs`(匯入與再匯出)、`WClusterCore.mjs`(轉傳 `init`, 僅e-means)、`WClusterMat.mjs`(`kEmeans` 之鍵表)、JSDoc(`WCluster.mjs`、`WClusterMat.mjs`)、README(選項表與〈Initialisation〉節)、`g-cluster-eMeans.mjs`(範例).
- **盤點指令**: `git grep --no-index -n "function initKMeansPP" -- src` 須只有 `WClusterUtil.mjs` 一處; `git grep --no-index -nE "initKMeansPP\(" -- src` 之呼叫點須只有 `WEmeans.mjs`(e-means)與 `WClusterLloyd.mjs`(對照組); `git grep --no-index -n "init" -- src/WClusterCore.mjs src/WClusterMat.mjs` 須見轉傳與鍵表各一處.
- **判準**: 已套(站點全集6/6, 單一擁有者1處).
- **測試**: `test/unit-eMeans.test.mjs` 之「e-means: init選項」8案、API「init: 3群明顯分離之小資料…」「init: 不做PCA…」2案、Lloyd 區之 `initKMeansPP`「依D^2抽取候選…」「D^2和為0時隨機取列」「平方距離和溢位時仍回傳有限中心」與「lloyd 之init為kmeans++…」4案; 變異 `node test/tools/mutate-eMeans.mjs` 之 M43~M59(17項皆被殺, 其中M57~M59為外審指出原測試未殺之變異); 前後對拍(預設行為逐位不變, 540項)見本輪報告. `initKMeansPP` 相對HEAD之唯一行為差異: 首個候選必入選(`|| bestRow < 0`), 僅影響距離平方和溢位為Infinity之輸入(超出API之1e100限制, 內部直接呼叫者), 原為寫入NaN中心; 有限輸入逐位不變.
- **評測依據**: 判準(事先定): 分離型資料品質顯著較佳且小資料局部解比例下降、無結構與重疊資料不劣化、含初始化之距離次數與CPU時間低於Lloyd(隨機)@25之0.5倍; 結果為品質成立(4/6大資料、4/4小資料)、不劣化成立(5/5)、成本部分成立(距離次數成立、CPU時間未達); 依任務「部分成立則仍可添加為選項並寫明適用條件」添加.

## R-OPT-01 全部入口之opt(本身之狀態與各鍵)經wsemi `getOptReader` 讀取(規格V4丙、V11、K3與其例外)

- **依據**: 跨套件規格〈輸入參數之檢測機制〉§4 V4(丙)、V11、K3與其例外(§11〈決定可重現性之opt比照〉〈決定資料口徑之opt比照〉); 第795項(主控2026-12-02裁定: 凡 `getOptReader` 判為 `'invalid'`、`'unreadable'` 之opt依V4丙處置; 共用鍵一併改經 `getOptReader`; 轉傳 `opt.debug`/`opt.funLog`; `seed`、`kNumber` 列K3例外; 原則14不留相容). `getOptReader` 為opt之取值(只讀一般物件之自有屬性、每鍵一次、讀取拋錯與非預期之輸入視為未給)、種類檢測與 `opt.debug` 警告之單一擁有者,本庫不自寫 `pickOpt` 類,不自寫判型(`isPlainObj`、`getPrototypeOf`、`try/catch` 包讀取).
- **規則**:
  1. 讀opt之入口一律以 `getOptReader(tag, opt)` 之 `rd` 讀鍵(含 `rd.read` 轉傳): 只讀一般物件之自有屬性、每鍵一次; 一般之鍵(K3)非預期之輸入與讀取拋錯(存取器拋錯)視為未給、取預設,不報錯. `undefined`、`null`(opt本身與各鍵)視為未給.
  2. **嚴格鍵(K3例外,`rd.strict`)**: `kNumber`(決定分群數,須為1至數據列數之整數,數字或數字字串)、`seed`(決定可重現性,須為安全整數,數字或數字字串; 僅 `mode` 為 `'k-means'`、`'e-means'` 時讀取,`'k-medoids'` 不使用即不讀,等同未宣告之鍵V7)給了而無效即拒,讀取拋錯亦拒; 訊息固定(V19)、不回顯值(V20): `invalid opt.kNumber: must be an integer from 1 to the number of data rows`、`invalid opt.seed: must be a safe integer`; 通過後以轉換後之數值使用(K4).
  3. **有嚴格鍵之入口**對非一般物件之opt(`rd.opt` 為 `'invalid'`: 陣列、函數、類別實例、Date、包裝物件、繼承自他物件者、字串、數字、已撤銷之函數Proxy; `'unreadable'`: 已撤銷之物件Proxy、`getPrototypeOf` 陷阱拋錯之Proxy)**拒收** `invalid opt: must be a readable object`(V4丙; 由 `rd.strict` 拋出); **無嚴格鍵之入口**對之整份視為未給(各鍵取預設,`rd` 對非一般物件一律回預設).
  4. `opt.debug` 為 `true` 時,非預期之鍵經 `opt.funLog`(否則 `console.warn`)輸出固定詞彙之警告(`[<tag>] invalid opt.<鍵>: must be <描述>, using default <預設>`,不含值; 同tag同鍵每個行程一次; 嚴格鍵不警告而直接拒); `WClusterCore` 以 `rd.debug`、`rd.funLog` 轉傳給 `parseOpt`(e-means之選項解析,tag為 `w-cluster e-means`),使警告同出於公開入口之 `opt.debug`、`opt.funLog`.
- **站點全集**(讀opt之入口,逐入口判定有無嚴格鍵; 狀態: 已套/刻意不套/不適用):

| 入口 | 讀opt之處 | 嚴格鍵 | 非一般物件之opt | 狀態 |
|---|---|---|---|---|
| `WCluster.cluster` → `WClusterCore.mjs` | `mode`、`kNumber`、`seed`(僅k-means、e-means)、`usePCA`、`nCompNIPALS`、`funDist`、`useMethod`; mode為e-means時另讀6個e-means鍵與 `debug`、`funLog`(轉傳) | `kNumber`(所有mode)、`seed`(k-means、e-means) | 拒收 | 已套 |
| `WCluster.PCA` → `WPCAMat.mjs` | `scale`、`nCompNIPALS` | 無 | 視為未給 | 已套 |
| `WEmeans.mjs` `parseOpt`(`resolveRecipe`、`emeans` 經之) | e-means之7鍵(`nEpochs`、`batchSize`、`alpha0`、`batchLaw`、`unusedThreshold`、`seed`、`init`) | `seed` | 拒收 | 已套 |
| `WEmeans.mjs` `emeans` 之內部選項 | `stats`、`initRows`、`initCentroids`(經 `opt && opt.x`,於 `parseOpt` 通過後才讀) | 不適用(內部選項) | 同 `parseOpt`(先於內部選項被拒) | 刻意不套(內部選項,讀取拋錯屬內部呼叫者之責) |
| `WClusterMat.mjs`(`kMedoids`/`kMeans`/`kEmeans`) | `WClusterCore` 自建之物件 | 不適用 | 不適用 | 不適用(只收Core自建之一般物件;`kEmeans` 不再自行檢測 `kNumber`、`seed`,已由Core檢測並轉為數值) |
| `WClusterLloyd.mjs` `lloyd` | `nIter`、`seed`、`init` 等 | 不適用 | 不適用 | 刻意不套(評測與測試用之對照組,不由 `WCluster` 匯出,輸出須逐位不變(R-EM-01、R-EM-06)) |

- **盤點指令**: `git grep --no-index -nE "isPlainObj|plainKind|Object\.getPrototypeOf" -- src` 應為空(不自寫判型,亦無 `isPlainObj`); `git grep --no-index -nE "lodash-es/get" -- src/WClusterCore.mjs src/WEmeans.mjs` 應為空(Core、parseOpt不再以lodash `get` 讀opt; `WPCAMat.mjs` 之 `get` 只用於讀資料 `get(data, 0, [])`,`WClusterMat.mjs` 之 `get` 讀Core自建之物件); `git grep --no-index -n "getOptReader(" -- src` 應只見 `WClusterCore.mjs`(`'w-cluster cluster'`)、`WPCAMat.mjs`(`'w-cluster PCA'`)、`WEmeans.mjs`(`parseOpt` 一處)與註解; `git grep --no-index -n "rd.strict(" -- src` 應只見Core之 `kNumber`、`seed` 與 `parseOpt` 之 `seed`; `git grep --no-index -n "kNumberRaw" -- src test` 應為空.
- **測試**: `test/unit-optRead.test.mjs`(公開入口15案: 非一般物件拒收/視為未給、`kNumber`/`seed` 嚴格、存取器拋錯、只讀自有屬性、每鍵一次、`opt.debug`/`opt.funLog` 與其轉傳)、`test/unit-eMeans.test.mjs` 之「V4丙/K3例外: 有嚴格鍵(seed)之入口…」「K3例外: opt.seed給了而無效即拒…」「V4/V11: parseOpt只讀…」「K3 opt.debug: parseOpt…」「K4: parseOpt之數值鍵…」「K3例外: kNumber給了而非1至n之整數…」「V4丙: cluster有嚴格鍵…」「V4/V11: mode為e-means時…」「既有mode不讀取e-means專屬之opt鍵(…讀取次數為0)」; 變異(`node test/tools/mutate-eMeans.mjs`,83項全被殺): M20、M28、M30、M31、M38、M39、M43、M50、M51、M60~M81.
- **有效輸入不變之證據**: 新舊對拍(L3)279案(4組資料 × 各mode之有效opt與K3非預期鍵值、`PCA` 之opt、`parseOpt`/`resolveRecipe`; 工具自證「多一案/少一案/改一個數字」皆判為不同、舊版對舊版0差異): 對本輪起點(第795項前輪成果)與對HEAD(第795項前)兩個基準,非改變處置之180案皆逐位相同(0差異); 改變處置者(名稱 `CHG-`: 非一般物件之opt、無效之 `kNumber`/`seed`、存取器拋錯等)對HEAD 99/99案不同、對本輪起點89/99案不同(其餘10案為前輪已改變者).
- **判準**: 已套(站點全集6列: 已套3、刻意不套2、不適用1).

## 已知限制(未做之項目,非死碼)

- `WClusterLloyd.lloyd`(評測對照組,不由 `WCluster` 匯出)之opt仍以直接讀取取值(`opt.nIter` 等),不經 `getOptReader`: 輸出須逐位不變(R-EM-01、R-EM-06),且只供評測與測試之內部呼叫.
- `emeans` 之內部選項(`stats`、`initRows`、`initCentroids`)仍以 `opt && opt.x` 讀取(僅於 `parseOpt` 通過 = opt為一般物件或未給之後).
- e-means不含: spherical模式、`max_points_per_centroid`、量化、IVF近似指派、分散式/GPU、論文3.2節之慢速EMA收尾.
- 論文縮放律以 n/k>=8、高維嵌入資料擬合; 低維、小n、小k、重疊或無結構資料之表現見 `toolg/evalEmeans/REPORT.md`.
