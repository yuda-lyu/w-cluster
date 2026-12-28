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
| R-OPT-01 | 全部入口之opt(本身之狀態與各鍵)一律經wsemi `getOptReader` 讀取(規格V4丙、V11),不自寫判型; `kNumber`、`seed`(`rd.strictInt`,第951項起; 原 `rd.strict` 加 `Number`)與 `mode`(`rd.strictEnum`)、`usePCA`、`funDist`(`rd.strict`; 2026-12-15 cl1208 起)為K3例外; 有嚴格鍵之入口對非一般物件之opt拒收,無嚴格鍵者視為未給; 業務鍵以 `keys` 預讀,先於 `debug`、`funLog`(V11; `WCluster.cluster` 之模式專用鍵為例外) | 已套(2026-12-02 第795項最末輪,2026-12-15 增3鍵,2026-12-29 增 `keys` 預讀; 評測對照組 `lloyd` 刻意不套) |
| R-OBJ-01 | 物件陣列(ltdt)之有效欄位與取值: 有效欄位須每列皆有且每格為有效數字(`isenum`),檢測後以 `Number` 轉值使用且每格只讀一次(K4); 不以lodash `each`/`values` 對資料列走訪(`length` 欄名); 各列欄集合不一致只取各列皆有之數值欄; 無有效欄位(含有空物件列者)拒收 | 已套(2026-12-06 第951項④; 空物件列 2026-12-29) |
| R-MAT-01 | 純矩陣(mat)輸入之各列等長、各格 `isenum` 判定後 `Number` 轉值(每格只讀一次),只在 `checkMat` 實作一份,`WCluster.cluster` 之mat路徑與 `WCluster.PCA` 共用; 三mode、`usePCA` 真假一致; 僅1列者亦得帶位置之訊息; 不改寫使用端資料,各列於呼叫當下取定,`gltdt` 為該等原列之同一參照 | 已套(2026-12-15 cl1208; 2026-12-29 cl1753 修訂) |
| R-JB-01 | `jaccardBitset`/`packBits` 之位元以 `isenum`+`Number` 判定為0或1(K4),布林與其他值拋錯(K5、N2); `rows` 之型別、各列之型別與列長比照 `phiBitset` 檢測; 訊息只帶位置 | 已套(2026-12-06 第951項④; 列之檢測 2026-12-29) |
| R-KM-01 | 以距離函數 `funDist(i, j)` 之 k-medoids: `pamMedoids`(PAM 之 BUILD + SWAP〔FastPAM1 之求法〕,恰取 k 個中心、同分取序號小者、降幅 ≤ tol 即停)與 `claraMedoids`(CLARA,種子以 `makeRng` 之 32 位元輸出 ÷ 2^32)為本庫之自寫,不用內附之 `src/k-medoids` 與 npm `k-medoids`(理由逐條見本規則); 使用者之 `funDist` 之回傳值於全庫(含 `WCluster.cluster` 之兩種 k-medoids 後端)以 `checkDist` 同一判準與訊息檢測 | 已套(2026-12-07 擴充案; `cluster` 之檢測 2026-12-29) |
| R-PHI-01 | `phiBitset` 之 phi 距離(1 − phi; 0/1 列之皮爾森相關)與 `jaccardBitset` 同類、共用 `popcount32` 與位元判定之規則(R-JB-01); 分母為 0 者 phi 記 0、結果夾於 [−1, 1] | 已套(2026-12-07 擴充案) |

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
- **盤點指令**: `node node_modules/mocha/bin/mocha.js test/unit-eMeans.test.mjs --no-parallel`; 變異證明(單點變異142項〔M01~M140 缺 M40,另 M11b、M11c、M11d〕,須全部被殺; 並含 `test/unit-optRead.test.mjs`、`test/unit-objRows.test.mjs`、`test/jaccardBitset.test.mjs`、`test/unit-nComp.test.mjs`、`test/unit-checkMat.test.mjs`): `node test/tools/mutate-eMeans.mjs`(結果見 `test/_tmp/mut-eMeans/result.tsv`; 源碼改動使變異片段不再唯一時顯示SKIP,須同步更新該工具之變異表; 子行程無mocha摘要行者顯示UNDECIDED,不算被殺,須重跑該項).
- **尾批與更新次數**: 總更新次數 `M = Σ ceil(各走訪列數/B)`(保留尾批,與參考實作 `tail_policy: keep` 相同),與論文文字 `T*floor(n/B)` 在n不能被B整除時不同.
- **判準**: 已套.

## R-EM-03 API形狀與既有行為

- **規則**: `WCluster.cluster(data, { mode: 'e-means', ... })` 回傳 `{ keys, ginds, gmat, gltdt }`,`ginds` 依群編號由小到大、空群不輸出、群內index遞增(與 `kMeans` 一致); 各群中心為該群成員之平均(最後走訪之標籤與收尾中心一致); `seed` 給定則可重現. `mode: 'k-means'`、`'k-medoids'` 之程式路徑只允許「新增分支」,不得改既有分支(`WClusterMat.mjs` 之 `kMeans`/`kMedoids`、`WClusterCore.mjs` 既有欄位). **修訂(2026-12-02,第795項;使用者授權之主控裁定,原則14不留相容)**: 既有mode之opt讀取全面改經 `getOptReader`(R-OPT-01): `WClusterCore.mjs` 之共用鍵(`mode`、`usePCA`、`funDist`、`useMethod`)之判準逐字沿用(改以 `rd(鍵, 預設, 檢測, 描述, 預設描述)` 表達),`kNumber`、`seed` 改為K3例外(給了而無效即拒); 非一般物件之opt由「共用鍵照讀」改為拒收. 有效輸入之輸出逐位不變(新舊對拍,見R-OPT-01). **再修訂(2026-12-06,第951項④續;主控裁示「CL3 本輪改」,K3 一般執行參數)**: 共用鍵之 `nCompNIPALS` 不再「判準逐字沿用」(原 `cint(rd(…, isnum, 'a number', '2'))`: 以 `isnum` 判而不轉值,`0`、負數原樣交給 `ml-pca` 而以其原生訊息拒收,非整數經 `cint` 靜默取整,`'0x3'`、`Infinity` 等 `isnum` 收而轉成不當之值): 改為 `rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')`(`WClusterCore.mjs`、`WPCAMat.mjs` 各一處,同一鍵單一解讀)——須為正整數(數字或數字字串,轉換後使用,K4),給了而無效(`0`、負數、非整數、非數字字串、`Infinity`、`NaN`、布林、BigInt、包裝物件、陣列、物件、存取器拋錯)一律視為未給而取預設2,不報錯(K3;`opt.debug` 為 true 時固定詞彙警告 `invalid opt.nCompNIPALS: must be a positive integer, using default 2`,不含值). 有效正整數之輸出逐位不變; **刻意不變**: 有效值超過資料之維度時 `WPCAMat` 仍拒收(上限取決於資料而非 opt 本身,不取預設; 該訊息於2026-12-15 cl1208 由回顯 `N` 改為固定詞彙,見下一段). 理由: 原判準之缺陷為 `0`、負數之訊息來自第三方函式庫而非本庫之固定訊息、非整數靜默取整(`2.9` 得3維)、`isnum` 收 `'0x3'`/`Infinity`,依 K3(一般執行參數無效即取預設)、K4(檢測之值即使用之值)改之,且依原則14不留相容. **再再修訂(2026-12-15,cl1208;主控裁示2、4,原則14不留相容)**: ①`mode`、`usePCA`、`funDist` 由K3一般鍵改列K3例外之嚴格鍵(決定演算法、資料口徑與距離,給了而無效即拒,`undefined`、`null` 視為未給; `mode` 以 `rd.strictEnum`,`usePCA`、`funDist` 以 `rd.strict`; 詳見R-OPT-01); `WClusterMat.mjs` 之mode白名單(Core 已拒收非三值而不可達)隨之移除; ②`WPCAMat` 之維度超限訊息改為固定詞彙 `invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[D] of data`(`D` 為資料維度,不含使用者輸入之 `N`,K9); ③純矩陣輸入改經單一入口 `checkMat`(R-MAT-01). 有效輸入之輸出逐位不變(新舊對拍409案,見cl1208報告). **四修訂(2026-12-29,cl1753;主控裁定)**: `k-medoids` 之兩種後端對使用者之 `funDist` 之回傳值加檢測(R-KM-01),`gltdt` 改取自呼叫當下之各列(R-MAT-01); 有效輸入之輸出逐位不變(新舊對拍1559案,0處不同).
- **站點全集**: `WClusterCore.mjs`(轉傳e-means之opt鍵)、`WClusterMat.mjs`(`kEmeans`; 2026-12-15 起無mode白名單)、`WCluster.mjs`(JSDoc).
- **盤點指令**: `git diff -- src/WClusterCore.mjs src/WClusterMat.mjs`(第795項起不再只有新增行: `WClusterCore.mjs` 之opt讀取全改為 `rd`/`rd.strict`/`rd.read`,`WClusterMat.mjs` 之 `kEmeans` 去除 `kNumberRaw` 與自有之 `seed` 檢測、改取 `Math.min(kNumber, n)`;見R-OPT-01); `node node_modules/mocha/bin/mocha.js test/kMeans.test.mjs test/kMedoids-simple.test.mjs test/kMedoids-large.test.mjs test/kMedoids-large-suggest.test.mjs test/PCA.test.mjs --no-parallel`(既有測試須維持原樣全綠).
- **測試**: `test/unit-eMeans.test.mjs` 之「WCluster.cluster mode=e-means(API)」.

## R-EM-04 輸入檢測(跨套件規格 `輸入參數之檢測機制`)

- **規則**:
  - 資料為必須參數: e-means路徑之 `flattenMat` 要求非空陣列之等長陣列列(形狀先於配置記憶體檢測),每個元素為有效數字(數字或數字字串,以wsemi `isenum` 判定,轉換後之值才使用,K4)且絕對值不大於1e100(使平方、內積與各群之和不溢位; **以使用端給的原始格為準**: `WCluster.cluster` 於 `checkMat`／`getEffMat` 之後、PCA之前以 `checkMaxAbs` 檢測,`usePCA` 為 `true`、`false` 皆同,物件陣列之 `j` 為 `keys` 之序; 2026-12-29 起,原於 `usePCA: true` 時只檢降維後之值; 其他mode無此上限),標記字串、`null`、布林、`NaN`、`Infinity`、BigInt皆拒收; 訊息為 `invalid data[i][j]: must be a valid number` 等,只帶位置與期望種類,不帶輸入值(V19、V20). 既有之 `data is not eff. array` 訊息維持(既有測試). 格數(列數 × 維度)之上限為明定之 4294967295(2^32 − 1,`MAX_CELLS`),於配置前以 `invalid data: must have at most 4294967295 cells` 拒收,與執行環境可配置之記憶體無關; 未逾上限而配置失敗者仍為 `invalid data: must be small enough to be processed in memory`(環境相依,只以替身測,測試不真的配置大塊記憶體).
  - opt本身須為一般物件(原型為 `Object.prototype` 或 `null`,含他realm之 `Object.prototype`); `undefined`、`null` 視為未給. 非一般物件(Date、包裝物件、類別實例、繼承自他物件者、陣列、函數、原始值、已撤銷之物件或函數Proxy、`getPrototypeOf` 陷阱拋錯之Proxy; `getOptReader` 判為 `'invalid'`、`'unreadable'`)者: 本庫有K3例外之嚴格鍵(`seed`、`kNumber`),故有嚴格鍵之入口(`parseOpt`/`resolveRecipe`/`emeans`、`WCluster.cluster`)**拒收**(`invalid opt: must be a readable object`,V4丙),無嚴格鍵之入口(`WCluster.PCA`)整份視為未給(逐入口之判定見R-OPT-01站點表). 讀取與判定一律經wsemi `getOptReader`(單一擁有者,不自寫; 2026-12-02 起取代 `isPlainObj` 閘門): `WEmeans.mjs` 之 `parseOpt` 以 `rd`/`rd.strict` 逐鍵讀取(只讀自有屬性、每鍵一次; 一般之鍵讀取拋錯者視為未給,檢測沿用 `isenum`/`iseint`/白名單,檢測後以 `Number(v)` 轉換使用,K4; `seed` 為嚴格鍵); `WClusterCore.mjs` 僅 `mode` 為 `'e-means'` 時才以 `rd.read` 讀取e-means專屬之opt鍵(既有mode不讀),並以 `rd.debug`、`rd.funLog` 轉傳 `opt.debug`、`opt.funLog` 給 `parseOpt`.
  - opt鍵(`nEpochs`、`batchSize`、`alpha0`、`batchLaw`、`unusedThreshold`、`init`(R-EM-08)): 未給或非預期之輸入(含超出範圍、BigInt、3.7、'0x3'、包裝物件)視為未給,改用預設,不報錯(K3); 數字字串轉換後使用(K4).
  - **K3例外之鍵(2026-12-02 第795項,主控裁定,規格§11〈決定可重現性之opt比照〉〈決定資料口徑之opt比照〉)**: `seed`(決定可重現性,給了無效值而改為隨機初始化會使使用端誤以為可重現)與 `kNumber`(決定分群數,超範圍改用2會靜默改變結果)給了而無效即拒,訊息固定且不回顯值(V19、V20): `invalid opt.seed: must be a safe integer`、`invalid opt.kNumber: must be an integer from 1 to the number of data rows`; `undefined`、`null` 視為未給(取預設); 讀取拋錯(存取器拋錯)亦拒; 數字字串轉換後使用(K4). 讀取一律以 `rd.strictInt`(第951項④起; 原以 `rd.strict` 加 `Number` 轉值, 檢測與訊息逐字相同, 唯一差異: `seed` 為 `-0`、`'-0'` 時轉值為 `0` 而非 `-0`, 結果相同). 檢測於 `WClusterCore`(公開入口)與 `parseOpt`(`seed`)之入口,先於任何分群計算.
  - 範圍: `nEpochs` 於 (0,1000]; `batchSize` 正整數; `alpha0` 於 (0,1]; `unusedThreshold` >= 0; `seed` 安全整數; `kNumber` 為1至n(數據列數)之整數,未給取預設2(預設值不因列數而改: 資料僅1列而未給時,`k-means`、`k-medoids` 拒收,`e-means` 以n為上限得1群; 使用端對僅1列之資料須明給 `kNumber: 1`).
  - 純矩陣輸入之各格檢測與轉值自2026-12-15(cl1208)起經單一入口 `checkMat`(R-MAT-01,三mode、`usePCA` 真假一致; 先於PCA與分群之任何計算),`flattenMat` 仍為e-means之第二道(形狀與格數上限先於配置記憶體; 降維後之值之絕對值上限1e100); `nCompNIPALS` 之讀取自2026-12-06第951項④續起依R-EM-03之再修訂; 物件列之欄位篩選與取值(原 `getEffKeys`/`getEffData`)自2026-12-06(第951項④)起依R-OBJ-01(`isenum` 判定、`Number` 轉值,與mode、`usePCA` 無關).
- **盤點指令**: `git grep --no-index -nE "isenum|iseint" -- src` 應只出現在 `WClusterCheckMat.mjs`(`isenum`: 純矩陣各格,R-MAT-01)、`WClusterCore.mjs`(`isenum`: 物件列之取值,R-OBJ-01; `kNumber`、`seed` 之整數檢測已由 `rd.strictInt` 內建,Core不再匯入 `iseint`)、`WEmeans.mjs`(opt)、`WClusterUtil.mjs`(`flattenMat`)、`jaccardBitset.mjs`(R-JB-01)、`phiBitset.mjs`(`isenum`: 位元判定; `iseint`: `funDistIndex` 之數字字串索引; R-PHI-01)、`pamMedoids.mjs`(`iseint`: `n`、`k`, R-KM-01)與上列各檔之註解; 不得自寫等價之數字檢測. `git grep --no-index -nE "isPlainObj|plainKind|Object\.getPrototypeOf" -- src` 應為空(opt之判型一律經 `getOptReader`,不得有自寫之原型判定,亦不再有 `isPlainObj`).
- **盤點指令(絕對值上限)**: `git grep --no-index -nE "checkMaxAbs\(|checkAbsCell\(" -- src` 應只見定義各1處(`WClusterUtil.mjs`)、`WClusterCore.mjs` 之 `checkMaxAbs(mat)` 1處(PCA之前)、`checkMaxAbs` 與 `flattenMat` 內之 `checkAbsCell(` 各1處; 上限之訊息只在 `checkAbsCell` 寫一份.
- **測試**: `1e100上限以使用者給的原始格為準(於PCA之前檢測)…`、`flattenMat 格數上限為明定之4294967295…`、`flattenMat 先驗各列之形狀再配置記憶體…`、`K3: opt鍵給了非預期之輸入`、`K4`、`V19/V20` 各案; `V4: opt為他realm之一般物件、包裝一般物件之Proxy時照常讀取其鍵`、`V4丙/K3例外: 有嚴格鍵(seed)之入口(parseOpt、resolveRecipe、emeans)對非一般物件之opt…拒收`、`K3例外: opt.seed給了而無效即拒…`、`V4/V11: parseOpt只讀opt之自有屬性…`、`K3 opt.debug: parseOpt之鍵給了非預期之輸入…`; API: `K3例外: kNumber給了而非1至n之整數…即拒…`、`V4丙: cluster有嚴格鍵…拒收`、`V4: opt為他realm之一般物件時e-means專屬選項照常生效`、`V4/V11: mode為e-means時e-means專屬選項只讀opt之自有屬性…`; 公開入口全部見 `test/unit-optRead.test.mjs`(R-OPT-01); 變異見R-OPT-01.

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
  1. 讀opt之入口一律以 `getOptReader(tag, opt, { keys })` 之 `rd` 讀鍵(含 `rd.read` 轉傳): 只讀一般物件之自有屬性、每鍵一次; 一般之鍵(K3)非預期之輸入與讀取拋錯(存取器拋錯)視為未給、取預設,不報錯. `undefined`、`null`(opt本身與各鍵)視為未給.
  2. **嚴格鍵(K3例外,`rd.strictInt`)**: `kNumber`(決定分群數,須為1至數據列數之整數,數字或數字字串)、`seed`(決定可重現性,須為安全整數,數字或數字字串; 僅 `mode` 為 `'k-means'`、`'e-means'` 時讀取,`'k-medoids'` 不使用即不讀,等同未宣告之鍵V7)給了而無效即拒,讀取拋錯亦拒; 訊息固定(V19)、不回顯值(V20): `invalid opt.kNumber: must be an integer from 1 to the number of data rows`、`invalid opt.seed: must be a safe integer`; 通過後以轉換後之數值使用(K4).
  2b. **嚴格鍵(K3例外,2026-12-15 cl1208,主控裁示2; `rd.strictEnum`、`rd.strict`)**: `mode`(決定演算法與其所依之資料,須為 `'k-medoids'`、`'k-means'`、`'e-means'` 之一; `rd.strictEnum`)、`usePCA`(決定分群所依之資料口徑,須為布林; `rd.strict` + `isbol`)、`funDist`(決定距離,須為函數,**所有mode皆讀**、僅 `'k-medoids'` 生效; `rd.strict` + `isfun`)給了而無效即拒,讀取拋錯亦拒,`undefined`、`null` 視為未給(取預設 `'k-medoids'`、`true`、`null`); 訊息固定、不回顯值: `invalid opt.mode: must be one of 'k-medoids', 'k-means', 'e-means'`、`invalid opt.usePCA: must be a boolean`、`invalid opt.funDist: must be a function`; 原為一般鍵(無效即取預設,`'kmeans'` 之筆誤靜默跑k-medoids、`'false'` 字串被當 `true`、非函數之 `funDist` 被忽略而用歐氏距離). 其餘之鍵(`nCompNIPALS`、`useMethod`、`scale`、e-means之選項)維持K3一般鍵.
  3. **有嚴格鍵之入口**對非一般物件之opt(`rd.opt` 為 `'invalid'`: 陣列、函數、類別實例、Date、包裝物件、繼承自他物件者、字串、數字、已撤銷之函數Proxy; `'unreadable'`: 已撤銷之物件Proxy、`getPrototypeOf` 陷阱拋錯之Proxy)**拒收** `invalid opt: must be a readable object`(V4丙; 由 `rd.strictInt` 拋出); **無嚴格鍵之入口**對之整份視為未給(各鍵取預設,`rd` 對非一般物件一律回預設).
  4. `opt.debug` 為 `true` 時,非預期之鍵經 `opt.funLog`(否則 `console.warn`)輸出固定詞彙之警告(`[<tag>] invalid opt.<鍵>: must be <描述>, using default <預設>`,不含值; 同tag同鍵每個行程一次; 嚴格鍵不警告而直接拒); `WClusterCore` 以 `rd.debug`、`rd.funLog` 轉傳給 `parseOpt`(e-means之選項解析,tag為 `w-cluster e-means`),使警告同出於公開入口之 `opt.debug`、`opt.funLog`.
  5. **讀取次序(規格V11; 2026-12-29,cl1753,主控裁定)**: 各入口以 `getOptReader` 之 `keys` 列出全部業務鍵使其預讀,`debug`、`funLog` 晚於全部業務鍵. **例外**: `WCluster.cluster` 只預讀各mode共同之鍵(`COMMON_KEYS`: `mode`、`kNumber`、`usePCA`、`nCompNIPALS`、`funDist`、`useMethod`); 模式專用鍵(`seed`,與e-means之 `nEpochs`、`batchSize`、`alpha0`、`batchLaw`、`unusedThreshold`、`init`)須待 `mode` 判定後才讀(R-EM-04、V7: 該mode不使用之鍵不讀取),故晚於 `debug`、`funLog`. 直接呼叫 `parseOpt` 時七鍵皆預讀,無例外.
- **站點全集**(讀opt之入口,逐入口判定有無嚴格鍵; 狀態: 已套/刻意不套/不適用):

| 入口 | 讀opt之處 | 嚴格鍵 | 非一般物件之opt | 狀態 |
|---|---|---|---|---|
| `WCluster.cluster` → `WClusterCore.mjs` | `mode`、`kNumber`、`seed`(僅k-means、e-means)、`usePCA`、`nCompNIPALS`(`rd.int`,正整數,第951項④續)、`funDist`(所有mode皆讀)、`useMethod`; mode為e-means時另讀6個e-means鍵與 `debug`、`funLog`(轉傳) | `mode`(`rd.strictEnum`)、`kNumber`(所有mode)、`seed`(k-means、e-means)、`usePCA`、`funDist`(`rd.strict`) | 拒收 | 已套 |
| `WCluster.PCA` → `WPCAMat.mjs` | `scale`、`nCompNIPALS`(`rd.int`,正整數,第951項④續) | 無 | 視為未給 | 已套 |
| `WEmeans.mjs` `parseOpt`(`resolveRecipe`、`emeans` 經之) | e-means之7鍵(`nEpochs`、`batchSize`、`alpha0`、`batchLaw`、`unusedThreshold`、`seed`、`init`) | `seed` | 拒收 | 已套 |
| `WEmeans.mjs` `emeans` 之內部選項 | `stats`、`initRows`、`initCentroids`(經 `opt && opt.x`,於 `parseOpt` 通過後才讀) | 不適用(內部選項) | 同 `parseOpt`(先於內部選項被拒) | 刻意不套(內部選項,讀取拋錯屬內部呼叫者之責) |
| `WClusterMat.mjs`(`kMedoids`/`kMeans`/`kEmeans`) | `WClusterCore` 自建之物件 | 不適用 | 不適用 | 不適用(只收Core自建之一般物件;`kEmeans` 不再自行檢測 `kNumber`、`seed`,已由Core檢測並轉為數值) |
| `WClusterLloyd.mjs` `lloyd` | `nIter`、`seed`、`init` 等 | 不適用 | 不適用 | 刻意不套(評測與測試用之對照組,不由 `WCluster` 匯出,輸出須逐位不變(R-EM-01、R-EM-06)) |
| `pamMedoids.mjs` `pamMedoids`(2026-12-07, R-KM-01) | `maxIter`(`rd.int`)、`tol`(`rd.num`) | 無 | 視為未給 | 已套 |
| `claraMedoids.mjs` `claraMedoids`(2026-12-07, R-KM-01) | `seed`(`rd.strictInt`)、`nSamples`、`sampleSize`(`rd.int`)、`maxIter`、`tol` | `seed` | 拒收 | 已套 |

- **盤點指令**: `git grep --no-index -nE "isPlainObj|plainKind|Object\.getPrototypeOf" -- src` 應為空(不自寫判型,亦無 `isPlainObj`); `git grep --no-index -nE "lodash-es/get" -- src/WClusterCore.mjs src/WEmeans.mjs` 應為空(Core、parseOpt不再以lodash `get` 讀opt; `WPCAMat.mjs` 之 `get` 只用於讀資料 `get(data, 0, [])`,`WClusterMat.mjs` 之 `get` 讀Core自建之物件); `git grep --no-index -n "getOptReader(" -- src` 應恰5行: `WClusterCore.mjs`(`'w-cluster cluster'`)、`WPCAMat.mjs`(`'w-cluster PCA'`)、`WEmeans.mjs`(`parseOpt` 一處)、`pamMedoids.mjs`(`'w-cluster pamMedoids'`)、`claraMedoids.mjs`(`'w-cluster claraMedoids'`),且5行皆帶 `keys:`; `git grep --no-index -n "rd.strictInt(" -- src` 應只見Core之 `kNumber`、`seed`、`parseOpt` 之 `seed` 與 `claraMedoids` 之 `seed`(4處); `git grep --no-index -nE "rd\.strict(Enum)?\(" -- src` 應只見 `WClusterCore.mjs` 之 `mode`(`strictEnum`)、`usePCA`、`funDist`(`strict`)3處(嚴格整數鍵一律 `rd.strictInt`,不自寫 `Number(rd.strict(…))`); `git grep --no-index -n "kNumberRaw" -- src test` 應為空; `git grep --no-index -n "rd.int(" -- src` 應只見 `WClusterCore.mjs`、`WPCAMat.mjs` 之 `nCompNIPALS` 各1處(第951項④續)與 `pamMedoids.mjs` 之 `maxIter`、`claraMedoids.mjs` 之 `nSamples`、`sampleSize`(R-KM-01); `git grep --no-index -n "rd.num(" -- src` 應只見 `pamMedoids.mjs` 之 `tol`; `git grep --no-index -nE "cint\(|wsemi/src/isnum|wsemi/src/cint" -- src/WClusterCore.mjs src/WPCAMat.mjs` 應為空(不再以 `cint(rd(…, isnum))` 讀正整數參數).
- **測試**: `test/unit-optRead.test.mjs`(公開入口: 非一般物件拒收/視為未給、`kNumber`/`seed` 嚴格、存取器拋錯、只讀自有屬性、每鍵一次、`opt.debug`/`opt.funLog` 與其轉傳; 「V11: debug、funLog晚於全部業務鍵之讀取」5案: 5個入口之讀取次序與模式專用鍵之條件讀取)、`test/unit-eMeans.test.mjs` 之「V4丙/K3例外: 有嚴格鍵(seed)之入口…」「K3例外: opt.seed給了而無效即拒…」「V4/V11: parseOpt只讀…」「K3 opt.debug: parseOpt…」「K4: parseOpt之數值鍵…」「K3例外: kNumber給了而非1至n之整數…」「V4丙: cluster有嚴格鍵…」「V4/V11: mode為e-means時…」「既有mode不讀取e-means專屬之opt鍵(…讀取次數為0)」; 變異(`node test/tools/mutate-eMeans.mjs`,100項全被殺;其中 M20、M30、M62、M70~M72 於第951項改指 `rd.strictInt` 之寫法): M20、M28、M30、M31、M38、M39、M43、M50、M51、M60~M81.
- **有效輸入不變之證據**: 新舊對拍(L3)279案(4組資料 × 各mode之有效opt與K3非預期鍵值、`PCA` 之opt、`parseOpt`/`resolveRecipe`; 工具自證「多一案/少一案/改一個數字」皆判為不同、舊版對舊版0差異): 對本輪起點(第795項前輪成果)與對HEAD(第795項前)兩個基準,非改變處置之180案皆逐位相同(0差異); 改變處置者(名稱 `CHG-`: 非一般物件之opt、無效之 `kNumber`/`seed`、存取器拋錯等)對HEAD 99/99案不同、對本輪起點89/99案不同(其餘10案為前輪已改變者).
- **判準**: 已套(站點全集8列: 已套5、刻意不套2、不適用1; 2026-12-07 增 `pamMedoids`、`claraMedoids` 2列, 測試在 `test/pamMedoids.test.mjs`、`test/claraMedoids.test.mjs` 之〈輸入檢測〉).

## R-OBJ-01 物件陣列(ltdt)之有效欄位與取值(規格 K4、K5、N1、N2、K9)

- **依據**: 跨套件規格〈輸入參數之檢測機制〉K4(檢測之值即使用之值)、§3.1(數字字串之格式)、§3.2 N1/N2; 下游盤查wr1206之CL1、CL2(2026-12-06,第951項④,主控裁定「缺陷先、同輪做A類」). 原 `getEffKeys`/`getEffData` 以lodash `each`、`values` 對資料列走訪,以 `isnum` 選欄而不轉值.
- **規則**:
  1. **有效欄位** = 每一列皆有該欄(自有可列舉字串鍵; 繼承而來者不算; `length` 視為一般欄名)且該欄各列之值皆通過wsemi `isenum`(有限數字,或去頭尾空白後為十進位寫法之數字字串且轉換後為有限數、未下溢). 任一列缺該欄、或任一列之值非有效數字(`null`、`undefined`、布林、`NaN`、`±Infinity`、`'0x10'`、`'Infinity'`、`'1e400'`、`'1e-400'`、標記字串如 `'-'`、包裝物件、BigInt等)者**整欄略過**,與該列為第幾列無關(原依標記字串出現在首列或末列而去留不同,位置相依). 欄之略過不報錯、不補值(沿用原「非數值欄略過」之慣例,標籤欄如名稱欄照舊不參與).
  2. **各列欄集合不一致**不拒絕: 只取各列皆有之數值欄,各列之值依同一欄序取出(原:僅部分列有之欄被保留,各列缺不同欄而個數相同時值錯位,個數不同時拋 `Inconsistent array dimensions` 或靜默以不等長向量計算).
  3. **欄名來源與欄序**: 取自首列之 `Object.keys`(僅首列有之欄才可能各列皆有); 欄序依JavaScript物件規則(整數形式之鍵先遞增排列,其餘依首列鍵之順序),與原行為相同,`keys` 與 `gmat`、`gmat` 各列之值同序. **不得**以lodash `each`、`values`、`keys` 等對資料列做走訪(其對含數字 `length` 鍵之物件當類陣列,欄名 `length` 之列取不到欄或取錯欄,非整數之 `length` 值則不受影響,故只在 `length` 為非負整數時發作).
  4. **取值**: 每格只讀一次(`dt[k]`),檢測通過即以 `Number(v)` 轉值使用,不再讀(K4; 存取器只被讀一次); 有限數字原值不變(含 `-0`),數字字串轉為數字(故 `gmat`(`usePCA: false` 時)為數字而非字串).
  5. **無任何有效欄位**拒收 `data has no effective numeric column`(固定訊息,不回顯值; 原 `usePCA: true` 拋 `invalid dimension of data`,`k-medoids` 搭配 `usePCA: false` 以空向量靜默分群). 任一列為空物件(無自有可列舉鍵; 含只有繼承鍵者)即無各列皆有之欄,同以此訊息拒收(2026-12-29 起; 原於列之種類判定即拋 `data is not of the same type`); 列之自有鍵無法列舉(讀取即拋錯)者不視為物件列,拋 `data is not of the same type`(僅1列時為 `invalid data[0]: must be an array`).
  6. 三種mode、`usePCA` 真假行為一致(原: `k-means` 字串數值欄一律拋、`k-medoids`、`e-means` 於 `usePCA: false` 時以字串之JavaScript隱式轉換勉強可分、`usePCA: true` 時全部拋).
  7. 純矩陣(`mat`,陣列之陣列)輸入**不**經此函數(不篩選欄位: 各格皆須有效,無效即拒); 其各列等長與各格檢測、轉值依R-MAT-01(2026-12-15 cl1208 起; 原不檢測,即 CL7).
- **站點全集**(對資料列取欄與取值之處): `src/WClusterCore.mjs` `getEffMat`(1處,已套). 其餘 `src/*.mjs` 對資料列無欄位走訪(`WClusterCore` 之 `takeRows` 只取定各列與其種類; `rowTypeOf` 對無自有可列舉鍵之物件只取鍵數,不讀值).
- **盤點指令**: `git grep --no-index -nE "getEffKeys|getEffData|dtpick|lodash-es/values" -- src/WClusterCore.mjs` 應為空; `git grep --no-index -nE "isenum\(v\)|Number\(v\)|propertyIsEnumerable\.call|Object\.keys\(ltdt\[0\]\)" -- src/WClusterCore.mjs` 應恰4行(各1處,均在 `getEffMat`).
- **判準**: 已套(站點1/1).
- **測試**: 空物件列之訊息見 `test/unit-rows.test.mjs`「列之種類與錯誤訊息」; `test/unit-objRows.test.mjs`(15案: 合成資料鑑別力、CL1之 `length` 整數欄(三mode x `usePCA` 真假,結果與改名為 `len` 者逐位相同)與唯一數值欄、缺不同欄值不錯位(兩個共同欄、其鍵序因列而異)、僅部分列才有或僅繼承之欄、後列自有但不可列舉之欄、非有效數字之值於首列/中間/末列皆整欄略過(18種值 x 3位置)、CL2之數字字串欄(4種寫法)與數值欄結果逐位相同且 `gmat` 為數字、`'0x10'`/`Infinity`/溢位/下溢之欄不入選、`-0` 原值不變與 `'-0'` 轉值、無有效欄位拒收、欄序(2案: 整數形式之鍵先遞增; 依首列之鍵順序、其餘列之鍵插入順序不同亦同)、K4每格只讀一次(存取器)、CL4之 `seed` 為 `-0`/`'-0'`/`0` 結果相同); 修前紅/修後綠見第951項報告; 變異見 `node test/tools/mutate-eMeans.mjs`(M20、M30、M62、M70~M72 已改指新寫法,另收 M82~M90、M98 為物件列取值之變異,100項全被殺).
- **有效輸入不變之證據**: 新舊對拍(L3)964案(821案有效輸入 + 113案無效之opt + 30案缺陷情境; 工具自證「多一案、少一案、改一個數字、少一個群成員、舊對舊0差異」皆如預期,並以4種植入新版之變異驗過語料可觀察): 有效輸入 821/821 逐位相同、無效之opt 113/113 拒收訊息逐字相同、缺陷情境 30/30 不同(逐案列於第951項報告).

## R-MAT-01 純矩陣(mat)輸入之單一檢測入口 `checkMat`(規格 K2、K4、K5、K9、N1、N2、V19、V20; 2026-12-15 cl1208)

- **依據**: 跨套件規格〈輸入參數之檢測機制〉K2(資料為必須參數)、K4(檢測之值即使用之值、每格只讀一次)、K5、K9、N1/N2、V19(訊息 `invalid <name>: must be <desc>`)、V20(不回顯值); 主控裁示1(2026-12-15,原則14不留相容). 原況: 純矩陣之各格只有 `mode: 'e-means'` 之 `flattenMat` 檢測; `k-means`、`k-medoids` 之 `usePCA: false` 與 `WCluster.PCA` 不檢,`null`、`NaN`、`'-'`、列長不一之矩陣靜默分群或以第三方之原生訊息失敗,數字字串於 `gmat` 保持字串(54格對照實測,見 `sgud/state/state.md` 與cl1208報告).
- **規則**:
  1. 純矩陣之檢測與轉值只在 `src/WClusterCheckMat.mjs` 之 `checkMat(data)` 實作**一份**; `WCluster.cluster` 之mat路徑(`WClusterCore.mjs`)與 `WCluster.PCA`(`WCluster.mjs`)皆經它,`WPCAMat.mjs` 不再檢測資料(只收已檢測之矩陣). 不得於他處另寫矩陣之 `isenum` 迴圈或列長檢測.
  2. 檢測: `data` 須為至少1列之陣列(`rowCountOf`: `isarr` 加合法之列數,`checkMat` 與 `WClusterCore` 共用,否則既有訊息 `data is not eff. array`; 不用wsemi `isearr`——其對僅1個元素之陣列另以該元素是否為空值判定,使單列之 `[[]]`、`[null]`、`[NaN]`、`['']` 得不到位置訊息,2026-12-29 改); 各列須為陣列或型別陣列(wsemi `isArrOrTypedArr`),首列非空且各列與首列等長; 外層與各列之 `length` 各只讀一次,且須為合法之陣列長度(非負整數、不大於 2^32 − 1; 外層另須 ≥ 1;外審實證: Proxy 等可使 `length` 回報字串如 `'0'`、小數、負數,使配置與走訪失準而略過格值檢測,字串列未經檢測即進入分群),不合者外層拒 `data is not eff. array`、各列拒 `invalid data[i]: must be an array`; 先驗全部列之形狀(列長先於格值),再逐格: 須通過 `isenum`(有限數字,或去頭尾空白後為十進位數字字串),以 `Number(v)` 轉值(K4,每格只讀一次; 有限數字原值不變,含 `-0`).
  3. 訊息(V19、V20,只帶位置,三mode × `usePCA` 真假一致): `invalid data[i]: must be an array`、`invalid data[0]: must be a non-empty array`、`invalid data[i]: must have the same length as data[0]`、`invalid data[i][j]: must be a valid number`. e-means 之絕對值上限1e100(訊息 `… with absolute value at most 1e100`)另由 `checkMaxAbs` 於PCA之前檢測(R-EM-04).
  4. 回傳為新建之一般陣列(複本),**不改寫使用端之資料**; `gmat`(`usePCA: false`)為轉值後之數字; `gltdt` 為使用者原列之同一參照,取自**呼叫當下**取定之各列(`WClusterCore.mjs` 之 `takeRows`,外層陣列之 `length` 與各列各只讀一次; 不複製列); 分群為非同步,`await` 之後不再讀 `data`,故呼叫後對外層陣列之替換、刪除、增加不影響 `ginds`、`gmat`、`gltdt`(2026-12-29 改; 原於 `await` 之後以 `data[ind]` 取列). 對同一列之**內容**之改動仍會見於 `gltdt`(同一參照,刻意不深拷貝); `usePCA: false` 時 `funDist(t1, t2)` 收轉值後之數字列(複本,非使用者原列).
  5. 打包列(`phiBitset`、`jaccardBitset` 產出之 `data`,各列為32位元整數之一般陣列)**經** `checkMat`(各字為有限數字,複本之值相同)、結果不變(「不受影響」指結果,不是略過檢測); 零長度之打包列(列長0)與其他空陣列列同,於兩入口皆為 `invalid data[0]: must be a non-empty array`(2026-12-29 改; 原於 `WCluster.cluster` 為 `data is not of the same type`); 型別陣列列於 `WCluster.cluster` 不收(`data is not of the same type`; 僅1列時為 `invalid data[0]: must be an array`),`WCluster.PCA` 收.
  5b. `WCluster.cluster` 之列之種類(`rowTypeOf`): 陣列(含空陣列)為矩陣列、物件(含空物件)為物件列,其餘(`null`、數字、字串、型別陣列等)與混用者拋 `data is not of the same type`,遇到即停不走訪其餘列; 僅1列者無「不一致」可言,為 `invalid data[0]: must be an array`(同 `WCluster.PCA`). 此拋錯在opt讀取之後(錯誤之先後不變).
  6. 檢測先於分群與PCA之任何計算. `usePCA: true` 時零變異欄由 `ml-pca` 以 `Cannot scale the dataset (standard deviation is zero at index N)` 拒收(第三方行為,數字與數字字串同,非本規則新增).
- **站點全集**(讀純矩陣各格之處): `WClusterCheckMat.mjs` 之 `checkMat`(1處,已套); 接線2處: `WClusterCore.mjs` 之mat分支、`WCluster.mjs` 之 `PCA`(2/2已套); 第二道: `WClusterUtil.mjs` 之 `flattenMat`(e-means: 形狀與格數上限先於配置、降維後之值之1e100上限; 直接單元測試依賴). 讀使用端之外層 `data` 之處(2026-12-29 盤點): `WClusterCore.mjs` 之 `rowCountOf(data)`、`takeRows` 之 `data[i]`,`checkMat`(PCA入口)之 `data[i]`,皆在首個 `await` 之前; `WCluster.PCA` 全程同步; `pamMedoids`、`claraMedoids`、`phiBitset`、`jaccardBitset` 為同步函數,不適用. 其餘 `src/*.mjs` 不讀使用端矩陣之格.
- **盤點指令**: `git grep --no-index -nE "checkMat\(" -- src` 應恰3行: 定義(`WClusterCheckMat.mjs`)、2處接線呼叫(`WCluster.mjs` 之 `checkMat(data)`、`WClusterCore.mjs` 之 `checkMat(rows)`); `git grep --no-index -nE "\bdata\[i|\(data[,)]" -- src/WClusterCore.mjs` 之程式碼命中應只有 `rowCountOf(data)`、`takeRows(data, n)` 與 `takeRows` 內之 `data[i]`(其後不再讀 `data`); `git grep --no-index -n "isenum" -- src/WClusterCore.mjs src/WCluster.mjs src/WPCAMat.mjs` 之命中除匯入與註解外須只在 `WClusterCore.mjs` 之 `getEffMat`(物件列,R-OBJ-01); `git grep --no-index -n "isArrLike" -- src` 應為空(以wsemi `isArrOrTypedArr` 判定,不自寫); `git grep --no-index -n "isArrOrTypedArr" -- src` 應只見 `WClusterCheckMat.mjs`、`phiBitset.mjs`、`jaccardBitset.mjs`(匯入與各1處判定).
- **判準**: 已套(接線2/2; 單一擁有者1處; 54格: 無效格於三mode × `usePCA` 真假一致拒收、有效之數字字串格轉為數字).
- **測試**: `test/unit-rows.test.mjs`(僅1列與多列之列之種類與訊息、呼叫後對外層陣列之替換／刪除／增加、對opt之改動、外層 `length` 與各列各只讀一次、僅1列時 `kNumber` 之實況); `test/unit-checkMat.test.mjs`(54格矩陣、各格與各列之檢測〔位置、不回顯值、轉值、讀取一次〕、合法用法不被拒〔單列、單欄、全同值、打包列、`-0`〕、`WCluster.PCA` 入口、`mode`/`usePCA`/`funDist` 嚴格鍵、`nCompNIPALS` 固定訊息、phiBitset 之 `isArrOrTypedArr`、單一入口之接線守門〔識別字掃描,附盲點自測〕); 第二道 `flattenMat` 直接呼叫時之各格檢測由 `test/unit-eMeans.test.mjs`「flattenMat 為第二道」案守住(公開入口已先經 `checkMat`,該案不經入口); 變異見 `node test/tools/mutate-eMeans.mjs` 之「checkMat」群 M104~M140(列長、轉值、PCA入口接線、Core接線、格值檢測、每列只讀一次〔M112〕、外層與各列 `length` 之合法性〔M127~M134〕與其上限 2^32 − 1 之邊界〔M139、M140; 案內以讀取索引設上限之 Proxy 防呆,使檢測被移除之變異於 50 次索引讀取即以明確訊息失敗,而不走訪數十億個索引致記憶體耗盡〕、`WClusterMat` 之 `invalid mode`〔M135〕、單列之維度取自首列〔M136〕、呼叫 `checkMat` 而不用其回傳〔M137、M138〕等).
- **已知限制**: ①`WClusterUtil.mjs` 之 `flattenMat` 仍自帶一份各格檢測(e-means第二道,與 `checkMat` 同訊息,維持原狀以不動既有直接單元測試; 兩者之接線不重複走訪使用端之原資料,`flattenMat` 讀 `checkMat` 之複本); ②(已解決,2026-12-29: `jaccardBitset` 之列型別與列長檢測見R-JB-01); ③**讀取次數之界線**(外審,cl1208; 2026-12-29 起各列只讀一次,`gltdt` 之列必為實際分群之列,下述差異已不存在; 以下為當時之記載): 「每格只讀一次」「每列只讀一次」只就 `checkMat` 內而言(`WCluster.PCA` 入口之整條路徑成立,有存取器案釘住). `WCluster.cluster` 於 `checkMat` 之前,既有之型別判定(`WClusterCore.mjs` 之 `each` 與 wsemi `isearr`)另讀各列一次、列長為 1 時另讀第 0 格一次,其後 `gltdt` 以 `data[ind]` 再取各列回傳; 使用之值仍必為 `checkMat` 所檢測者(用值即檢值,存取器於其後再讀回無效值即被拒),但**存取器式之外層資料**(其 getter 於各次讀取回不同之列)可使 `gltdt` 回傳之列與實際分群之列不同——屬對抗性輸入,不改(改須使 Core 之判型改為不讀格值而變動既有訊息、決定1之「零長度打包列維持原行為」); ④型別判定沿用既有之 `data is not of the same type`: `[[null],[1]]`、`[[],[1,2]]` 於 `cluster` 原得此訊息,2026-12-29 起兩入口皆為位置訊息(規則5b); ⑤偽造 `Symbol.toStringTag` 為 `'Array'` 之類陣列物件通過 `isArrOrTypedArr`(其各格仍逐格檢測轉值,不影響結果)、自設他種標籤之真陣列被拒,為 wsemi `isarr` 之既定語意,與決定3之列舉差異(`tmp` 對照 46 案 4 異,見 cl1208 報告)一致.

## R-JB-01 `jaccardBitset`/`packBits` 之位元判定(規格 K4、K5、N2、K9)

- **依據**: 下游盤查wr1206之CL6; K4(檢測之值即使用之值)、K5(布林與數字不互轉)、N2(有效數字,非有效者失敗)、K9. 原以 `if (v[i])` 之真假判位元,字串 `'0'` 為真而被當成1位元,`[['0','1'],['1','0']]` 兩列打包相同、距離0(應為1).
- **規則**: 每個元素須為 0 或 1: `toBit` 取候選值(須通過 `isenum` 後以 `Number(x)` 轉值,否則為 `NaN`; 不另設 number 之 0、1 快路徑,實測每趟耗時無差別),`packRow` 只接受候選值恰為 0 或 1(如 `'0'`、`'1'`、`' 1 '`、`'1.0'`、`'1e0'`、`'+0'`、`'-0'`). **布林(`true`/`false` 不當 1/0,K5)、`null`、`undefined`、`NaN`、`±Infinity`、其他數值(`2`、`0.5`、`-1`)、非數字字串(`'x'`、`''`、`'0x1'`)、包裝物件、BigInt、陣列、物件、函數、Symbol 一律拋錯**(原: 任何真值為1位元、任何假值為0位元); 訊息固定 `invalid rows[i][j]: must be 0 or 1`(`packBits` 直接呼叫時為 `invalid v[j]: must be 0 or 1`),只帶位置,不回顯值(K9). 對全為 `0`/`1` 數字之列,輸出與原相同(逐位). **列之形狀(2026-12-29,比照 `phiBitset`)**: `rows` 須為陣列(可為空陣列)、各列須為陣列或型別陣列(wsemi `isArrOrTypedArr`)、各列與首列等長,否則拋 `invalid rows: must be an array`、`invalid rows[i]: must be an array`、`invalid rows[i]: must have the same length as rows[0]`(與 `phiBitset` 逐字相同); 逐列檢測,先遇到者先拋(原: 字串列逐字元打包、列長不一者之距離只比較較短之部分而不拋錯).
- **站點全集**: `src/jaccardBitset.mjs` 之 `toBit`(判定)、`packRow`(打包,供 `packBits` 與 `jaccardBitset`)(1處判定,已套); 列之形狀: `jaccardBitset` 1處(已套); `packBits`(單列)、`jaccardBits`(熱路徑,兩打包列)刻意不檢列之型別與等長,由呼叫者負責.
- **盤點指令**: `git grep --no-index -nE "if \(v\[i\]\)|if \(x\)" -- src/jaccardBitset.mjs` 應為空(不以真假判位元); `git grep --no-index -n "isenum" -- src/jaccardBitset.mjs` 應見匯入與 `toBit` 內1處.
- **判準**: 已套.
- **測試**: `test/jaccardBitset.test.mjs` 之 describe「jaccardBitset: 列之形狀(比照phiBitset)」(與 `phiBitset` 同輸入同訊息)與「jaccardBitset: 位元之判定(K4、K5、N2)」5案(CL6 之 `'0'`/`'1'` 距離、數字字串多寫法與數值版逐位相同(D=5、32、33、70)、經 `WCluster.cluster` 結果相同、28種無效值拋固定訊息且不回顯、有效 `0`/`1`/`-0` 與第32位元之打包不變); 變異 M91~M97(不拋錯、布林當數字、不經 `isenum`、範圍放寬、不帶列索引、以真假判位元、不轉值)皆被殺.
- **已知限制**: 破壞性: 原接受之布林列(`true`/`false`)與其他真假值今改為拋錯(依K5,規格未定「1/0 布林」種類); `rows` 為非陣列、列非陣列、各列長度不等者 2026-12-29 起拒收(見規則).

## R-KM-01 以距離函數之 k-medoids(`pamMedoids`、`claraMedoids`)

- **依據**: 跨套件規格〈函數歸屬與數值計算來源〉(分群歸本庫; 優先用已依賴之成熟外部套件, 自寫須逐項列理由並經三層表、獨立參考解與退化案例); 〈輸入參數之檢測機制〉K2、K3與其例外(可重現性)、K4、V4丙、V19、V20; 需求: 使用端(Gitea #316)須以 0/1 列之 phi 距離對大量點做可重現之 CLARA, 並與其原實作之分群逐位相同.
- **外部套件之查核**(逐一, 2026-12-07):

| 套件 / 函數 | 版本 | 查核 | 合否 | 不合之處 |
|---|---|---|---|---|
| 內附 `src/k-medoids` `pam_build` | rust-kmedoids 之移植 | 讀碼 + 重複點之實跑 | 否 | 增益 ≤ 0 即提前停, 重複點多時中心少於 k 個(測試「重複點多於群數」對照之) |
| 內附 `src/k-medoids` `fastpam1`(與 `pam_build` 合用) | 同上 | 讀碼 + 合成之 0/1 列 phi 距離實跑 | 否 | 交換之條件為「變化 < 0」、無容許值: 3,000 組合成資料中 633 組出現總距離不變(或僅捨入)之交換、中心因此不同; 使用端另回報其資料上有兩組因此中心與群號不同(本庫無該資料, 未複驗) |
| 內附 `src/k-medoids` `pam`、`fasterpam`、`alternating` | 同上 | 讀碼 | 否 | `pam` 之 BUILD 同上; `fasterpam` 為首個改善即換(結果依次序而非最佳交換); 皆無 CLARA、無種子之抽樣 |
| npm `k-medoids`(`package.json` 之依賴) | 1.0.8 | 讀碼 + 實跑 | 否 | 初始中心取前 k 個相異元素(無 BUILD, 不含亂數)、每找到改善即換(非最佳交換)、每輪 O(k²·n²) 次距離計算、`k ≥ n` 拋錯、無 CLARA |
| 社群之 JavaScript CLARA 套件 | — | 網路查詢(2026-12-07) | 未見 | 查得者只有 PAM(上列 npm `k-medoids`), 無 CLARA |
| `ml-kmeans`、`ml-pca` | 7.0.1、4.1.1 | 讀碼 | 不適用 | 非 k-medoids |

- **三層表**:

| 層 | 內容 |
|---|---|
| 定義 | 於 n 點中選 k 個中心使各點至最近之中心之距離和最小(k-medoids 之目標); CLARA 為其抽樣近似: 取 nSamples 組樣本之 PAM 解中全體之距離和最小者 |
| 演算法 | PAM(Kaufman & Rousseeuw 1990): BUILD 貪婪加入使距離和降最多者至恰 k 個; SWAP 每輪取全部〔中心, 非中心〕中降最多之交換, 降幅 ≤ tol 停. 交換之變化以 FastPAM1(Schubert & Rousseeuw 2019)之最近 / 次近距離一次算出(與原始 PAM 逐候選重算同結果, 僅速度不同). CLARA(Kaufman & Rousseeuw): 第 2 組起之樣本含當下最佳之中心 |
| 實作 | `src/pamMedoids.mjs`(`pamBuild`、`nearestTwo`、`pamSwap`、`pamCore`、`distMatrixOf`; 距離方陣為列優先之 `Float64Array`, 每對只呼叫 `funDist` 一次)、`src/claraMedoids.mjs`(`sampleWithout`: 部分 Fisher–Yates; `assignAll`; `uniformOf`: 亂數 `makeRng(seed).u32() / 2^32`, 與 `WClusterUtil.mjs` 之 e-means 同一產生器) |

- **規則**:
  1. BUILD 恰取 k 個中心(增益為 0 亦照加); 同分(浮點值恰相等)一律取序號小者(BUILD 之第 1 個中心: 距離和嚴格較小者; 其後: 增益嚴格較大者; SWAP: 降幅嚴格較大者, 依非中心之序號、再依中心之位置); 各點歸於最近之中心, 同距取中心於 `medoids` 之位置小者.
  2. SWAP 之停止: 最佳交換之降幅 ≤ tol(預設 `1e-12`, 絕對量; 降幅恰等於 tol 亦停)即停; `maxIter`(預設 100000)為交換輪數之上限, 0 為只做 BUILD.
  3. `funDist(i, j)` 只以 i ≠ j 呼叫; `pamMedoids` 每對一次(i < j; 結果同時作為 (j, i)), `claraMedoids` 於各組樣本與指派時可能重複呼叫同一對; 各點至自身之距離恆為 0. 回傳須為非負之有限數(`number`), 否則拋 `invalid funDist(i, j): must return a non-negative finite number`(只帶索引; 判準與訊息只在 `checkDist` 寫一份). **`WCluster.cluster` 之 `funDist(t1, t2)`(`mode: 'k-medoids'`)同此判準與訊息**(2026-12-29,cl1753; 原不檢,`NaN` 等寫入距離矩陣而靜默分群): `fasterPAM` 於建距離矩陣時逐對檢測,`simple` 於每次呼叫時檢測(該後端亦以同一列呼叫,其值同樣被使用故一併檢測),訊息之 `i`、`j` 為列之索引; 極小之負捨入值(如 `-1e-17`)亦拒,使用端以 `Math.max(0, d)` 處理. 未給 `funDist` 之內建歐氏距離不檢(資料已檢測,平方溢位之行為維持原狀). 各點之距離和皆超過浮點可表示範圍, 或 CLARA 之全體總距離溢位, 拋 `invalid funDist: must return distances whose sum is finite`(不得輸出無效之中心).
  4. 輸入: `n` 為正整數、`k` 為 1 至 n 之整數(數字或數字字串, `iseint` 判定後轉值, K4), `funDist` 為函數, 皆為一般參數(K2), 無效即拋固定訊息(V19、V20); 空輸入(`n` 為 0)與 n < k 拒收.
  5. opt 經 `getOptReader`(R-OPT-01): `seed`(`claraMedoids`)為嚴格鍵(決定可重現性; `rd.strictInt`, 安全整數; 未給則用 `Math.random`); `nSamples`、`sampleSize`(不小於 k, 大於 n 者取 n; 預設 40 + 2k)、`maxIter`、`tol` 為一般執行參數(K3: 無效即取預設, `opt.debug` 時固定詞彙警告). `claraMedoids` 有嚴格鍵 ⇒ 非一般物件之 opt 拒收; `pamMedoids` 無嚴格鍵 ⇒ 視為未給.
  6. 回傳之 `medoids`、`assign` 為一般陣列; `assign[i]` 為所屬之中心於 `medoids` 之位置. 重複點使相異位置少於 k 時, 位置靠後之中心可能沒有任何點歸屬.
- **獨立參考解與對抗案例**(`test/pamMedoids.test.mjs`、`test/claraMedoids.test.mjs`): 窮舉之最佳解(n ≤ 9; k = 1 時相等、其餘不低於, 並以只做 BUILD 驗對照之鑑別力)、區域最佳(任一單一交換不降超過容許)、原始 PAM 之逐候選重算之對照實作(中心含次序、交換次數逐一相同; 另以整數距離使同分大量出現而逐一核對同分取法)、`tol` 恰等於降幅之邊界、距離和溢位、內附 `pam`/`pam_build` + `fastpam1` 於一般位置之資料之中心集合與總距離相同、依定義另寫之 CLARA(中心、群號、各組總距離逐位相同)、sampleSize ≥ n 時 = 以排列重排之 PAM(逐位)且總距離同全體之 PAM(並驗同分之例確實出現); 退化: 全部點相同(k = 1、3、n)、重複點多於群數(與內附 `pam_build` 之少取對照)、k = 1、k = n、n = 1、距離全同分、尺度 1e-13 之距離與 tol、n < k、空輸入、`funDist` 回傳 NaN / 負 / Infinity / 字串 / 包裝物件、由任意起始中心之 SWAP 與逐候選重算之對照逐一相同(含「換出之中心其後換回」)、極小之距離(1e-20)、`seed` 之均勻數逐位等於 mulberry32、給與未給 `seed` 對 `Math.random` 之取用、`tol` 與 `nSamples` 之傳至各組.
- **站點全集與盤點指令**: 使用者之 `funDist` 之呼叫共 3 處,皆經 `checkDist`(`git grep --no-index -n "checkDist(funDist(" -- src` 恰 3 行: `pamMedoids.mjs` 之 `distOf`〔`pamMedoids`、`claraMedoids` 之全部呼叫皆經之〕、`WClusterMat.mjs` 之 `kMedoidsFasterPAM`、`kMedoidsSimple`); 內附 `src/k-medoids` 只收距離矩陣,不呼叫距離函數(`git grep --no-index -niE "funDist|distanceFn|metric" -- src/k-medoids` 應為空); 距離和溢位之拒收 2 站(`git grep --no-index -n "throw new Error(MSG_SUM)" -- src/pamMedoids.mjs src/claraMedoids.mjs` 恰 2 行: `pamBuild`、`assignAll`); SWAP 之停止條件 1 站(`git grep --no-index -n "bestD >= -tol" -- src/pamMedoids.mjs` 恰 1 行); 亂數之來源 1 站(`git grep --no-index -n "uniformOf" -- src/claraMedoids.mjs` 見定義、呼叫與匯出). 變異: 新三檔之存活者皆為等價(2026-12-07 之 mutcheck, 摘要見 `sgud/state/state.md`). `cluster` 之檢測之測試: `test/unit-funDist.test.mjs`(12 種無效回傳值 × 兩後端 × `usePCA` 真假,與 `pamMedoids`、`claraMedoids` 同訊息; 僅一對無效時之索引; 有效值與 `funDist` 自身之拋錯不變; 內建歐氏不檢). 檢測之耗時(中位數): `fasterPAM` 600 列之逐維 Jaccard 70.4 → 70.3 ms, `simple` 120 列 405.3 → 449.2 ms(含每次查兩列之索引).
- **使用端回報之驗證**(Gitea #316, 2026-12-07; 本庫無該資料, 未複驗): `phiBitset` + `claraMedoids`(nSamples 5、sampleSize 3000)之 6 組分群, 中心(含次序)、全體總距離、各組總距離與群號皆與其原實作逐位相同. 本庫收件時改停止條件為「降幅 ≤ tol」, 只在降幅恰等於 tol 時與原稿有別; 本庫另以整數距離之暴力參考解核對(PAM 6,750 組、CLARA 2,125 組全同).
- **已知限制**: `tol` 為絕對量(距離之尺度遠大於 1 時須依尺度給); `pamMedoids` 建 n² 之方陣(大資料用 `claraMedoids`); 不由 `WCluster` 預設物件匯出、無 Web Worker 版(以檔案路徑匯入, 同 `jaccardBitset`).
- **判準**: 已套.

## R-PHI-01 `phiBitset` 之 phi 距離

- **依據**: 跨套件規格〈函數歸屬與數值計算來源〉(0/1 向量之相似度為分群之距離, 與 `jaccardBitset` 同類, 歸本庫); 〈輸入參數之檢測機制〉K4、K5、N2、V19、V20(同 R-JB-01).
- **外部套件之查核**: `jaccardBitset`(本庫)為 Jaccard 而非相關(兩列皆常為 1 者 Jaccard 近、phi 不近), 不合; w-statistic 之相關函數為逐元素之浮點累加(不打包位元、非 0/1 專用之整數次數式; 其速度於本用途未實測), 使用端之分群須與其原實作之次數式逐位相同(浮點累加之次序不同即可能差末位, 而 CLARA 之中心取決於距離之大小次序); 故以次數式自寫, 並以兩段式之皮爾森相關為獨立參考解(誤差 ≤ 1e-12), 另以 BigInt 之精確值核對次數式(4 萬組、位數至 6 千萬, 最大差 2.2e-16).
- **三層表**: 定義 = 兩 0/1 列之皮爾森相關(phi 係數), 距離 1 − phi; 演算法 = 次數式 (N·n11 − n1·n2) ÷ sqrt(n1·(N − n1)·n2·(N − n2))(各項為整數, N ≤ 2^26 時分子精確); 實作 = 位元打包(每 32 位一個 word, 一般陣列)+ `popcount32`(與 `jaccardBitset` 共用), `funDistIndex` 預先算好各列之 1 之位數.
- **規則**: 元素之判定同 R-JB-01(`isenum` + `Number`, 只收 0、1; 訊息 `invalid rows[i][j]: must be 0 or 1`); 列須為陣列或型別陣列(非 `DataView`)、等長; 某列全 0 或全 1(分母為 0)者 phi 記 0(距離 1, 與自身亦然 —— 自身之距離由分群函數以索引判為 0); 結果夾於 [−1, 1](分母大於 2^53 時捨入可使未夾之值為 ±1.0000000000000002 等, 測試有實例); 同因, 位數約 2 萬以上時內容相同之兩列之距離可能為 1.1e-16 而非恰 0(已知限制, 不改算式次序); `funDistIndex` 之索引收數字或數字字串(轉值後使用), 超出範圍或其他種類拋固定訊息; `funDist` 之引數須為同長之打包列(逐元素不檢, 同 `jaccardBits`). 回傳之 `data`(打包列)供 `funDist` 使用, 回傳後改動者其後之距離不保證(`funDistIndex` 用預先算好之各列之 1 之位數, 兩函數可得不同之值); 只於 README 與 JSDoc 寫明, 不複製(2026-12-29 主控裁定: 不改行為).
- **測試**: `test/phiBitset.test.mjs`(已知小案例、兩段式之皮爾森相關之對照〔位數 1 ~ 257、含全 0 / 全 1 之列〕、次數式之次序逐位、活躍度 0、列長 0、空陣列、2 位之列(分母恰為 1)、無 1 之列之打包、夾值〔先驗未夾者超出〕、型別陣列 / 數字字串逐位相同、經 `WCluster.cluster` 之純度、輸入檢測). 夾值於公開函數層未另設案(超出 [−1, 1] 之例需位數數千萬; 兩距離函數皆只經 `phiOfCounts`).
- **站點全集與盤點指令**: 距離之算式唯一經 `phiOfCounts`(`git grep --no-index -n "phiOfCounts(N, " -- src/phiBitset.mjs` 見定義與 `funDist`、`funDistIndex` 兩呼叫); 元素之判定 1 站(`git grep --no-index -n "isenum(x)" -- src/phiBitset.mjs` 恰 1 行).
- **判準**: 已套.

## 已知限制(未做之項目,非死碼)

- **CL3(第951項④評估,第951項④續已改)**: `nCompNIPALS` 之讀取已由 `cint(rd(…, isnum))` 改為 `rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')`(見R-EM-03之再修訂; 測試 `test/unit-nComp.test.mjs`,變異 M77、M80、M99~M103). 改前現況(2026-12-06 實測,`cl951b` 報告): `0`、負數經 `ml-pca`/`ml-matrix` 以其原生訊息拒收,`1.5`、`2.9`、`0.5`、`'0x3'` 靜默取整或轉值為 2、3、1、3,`Infinity` 以回顯該數值之訊息拒收. **限制 ① 已於2026-12-15(cl1208,主控裁示4)解決**: 有效值超過資料之維度時 `WPCAMat` 仍拒收(上限取決於資料,維持拒收而非取預設,與 `kNumber` 之 K3 例外同向),但訊息由回顯使用者輸入 `N` 之 `nCompNIPALS[N] is more than the dimension[D] of data` 改為固定詞彙 `invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[D] of data`(只帶資料之維度 `D`,K9; 測試 `test/unit-nComp.test.mjs`、`test/unit-checkMat.test.mjs`). **仍存之限制**: ②`WClusterCore` 與 `WPCAMat` 各自以 `rd.int` 讀取同一鍵(`cluster` 先讀並轉為有效整數再交 `WPCAMat`,後者再讀一次): 結果層互為備援(`cluster` 之下界/描述由 `opt.debug` 警告之來源 tag `w-cluster cluster` 區分,PCA 入口由 `WCluster.PCA` 之 `0` 案區分,兩者各有只有它抓得到之案).
- **CL7(原R-EM-04範圍外; 2026-12-15 cl1208 已解決,主控裁示1)**: 純矩陣輸入(`mat`)與 `WCluster.PCA` 之資料元素原不檢測、不轉值(`usePCA: true` 時 `ml-pca` 之行為: 元素為字串即拋 `Input data contains non-numeric values`; `usePCA: false` 時 `k-means` 拋、`k-medoids` 以JavaScript隱式轉換、`e-means` 之 `flattenMat` 檢測轉換); 現已經單一入口 `checkMat` 檢測與轉值,見R-MAT-01.
- `WClusterLloyd.lloyd`(評測對照組,不由 `WCluster` 匯出)之opt仍以直接讀取取值(`opt.nIter` 等),不經 `getOptReader`: 輸出須逐位不變(R-EM-01、R-EM-06),且只供評測與測試之內部呼叫.
- `emeans` 之內部選項(`stats`、`initRows`、`initCentroids`)仍以 `opt && opt.x` 讀取(僅於 `parseOpt` 通過 = opt為一般物件或未給之後).
- e-means不含: spherical模式、`max_points_per_centroid`、量化、IVF近似指派、分散式/GPU、論文3.2節之慢速EMA收尾.
- 論文縮放律以 n/k>=8、高維嵌入資料擬合; 低維、小n、小k、重疊或無結構資料之表現見 `toolg/evalEmeans/REPORT.md`.
