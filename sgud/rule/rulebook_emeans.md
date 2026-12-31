# 規則帳本:e-means

本檔為 `rulebook.md` 之分冊(2026-12-30 起,只搬移),總說明與索引見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依索引找到所在之檔.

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
| 走訪列數 | `[n]*(whole-1) + [round(frac*n)] + [n]`(ties-to-even); `whole` 為0時 `[max(1, round(frac*n))]` | 無 | `base.py:156-166`(`whole` 為0時無下限1) | `epochRows` |
| 收尾 | 最後一個走訪之指派平均;未被指派之群維持EMA位置 | 演算法1第12列 | `e_means.py:531-564` | `emeans` 收尾段 |

- **與參考實作之差異**(對論文: 初始質量取論文之1e-10,其餘與論文之式一致; 對參考實作: 見下): Float64且初始質量1e-10(參考實作為FP32與2^-16,首批權重因此不同,數值差異小); mulberry32亂數(逐位結果不同,同seed可重現),復活用之亂數流種子為 `epochSeed(seed, 0x5eed)`(參考實作為 `RandomState(seed)`); 距離核心為共用之單執行緒核心(參考實作用faiss.knn); 不含spherical/max_points_per_centroid/量化/IVF/分散式/GPU/論文3.2節之慢速EMA(參考 `e_means.py` 亦未實作慢速EMA); 每批次僅更新被指派之群之中心範數與批次統計(與逐批次重算全部範數在數學上等價,分裂後全量重算); API層(`kEmeans`)另對 `nEpochs<1` 時未走訪之列依最終中心補指派(參考實作回傳-1),且資料先置中; `nEpochs` 小於1而走訪列數捨入為0者至少走訪1列(2026-12-30,cl1910; 參考實作為0次更新,結果只為隨機初始中心之指派; `epochRows` 與參考實作之差異只在此一情形).
- **盤點指令**: `node node_modules/mocha/bin/mocha.js test/unit-eMeans.test.mjs --no-parallel`; 變異證明(單點變異193項〔M01~M195 缺 M40、M122、M128、M168、M169,另 M11b、M11c、M11d〕,須全部被殺; 所跑之測試檔見該工具之 `testFiles`): `node test/tools/mutate-eMeans.mjs`(結果見 `test/_tmp/mut-eMeans/result.tsv`; 源碼改動使變異片段不再唯一時顯示SKIP,須同步更新該工具之變異表; 子行程無mocha摘要行者顯示UNDECIDED,不算被殺,須重跑該項).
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
  - 範圍: `nEpochs` 於 (0,1000]; `batchSize` 正整數; `alpha0` 於 (0,1]; `unusedThreshold` >= 0; `seed` 安全整數; `kNumber` 為1至n(數據列數)之整數,未給取預設2(預設值不因列數而改: 資料僅1列而未給時,`k-means`、`k-medoids` 拒收,須明給 `kNumber: 1`; `e-means` 以n為上限得1群,不必明給); `useMethod: 'simple'` 之 `kNumber` 須小於列數(npm `k-medoids` 之限制;等於時由 `WClusterCore` 先以固定訊息之 `Error` 拒收,主控裁示 2026-12-30: 該套件拋字串而非 `Error`; `mode` 非 `k-medoids` 者不檢; 此檢查置於資料之全部檢查〔列之種類、`getEffMat`、`checkMat`〕之後、降維之前: 資料無效者先報資料之錯誤,訊息同 `fasterPAM`,2026-12-31,ir1995;測試: `unit-rows.test.mjs`「simple後端之kNumber須小於列數」).
  - 純矩陣輸入之各格檢測與轉值自2026-12-15(cl1208)起經單一入口 `checkMat`(R-MAT-01,三mode、`usePCA` 真假一致; 先於PCA與分群之任何計算),`flattenMat` 仍為e-means之第二道(形狀與格數上限先於配置記憶體; 降維後之值之絕對值上限1e100); `nCompNIPALS` 之讀取自2026-12-06第951項④續起依R-EM-03之再修訂; 物件列之欄位篩選與取值(原 `getEffKeys`/`getEffData`)自2026-12-06(第951項④)起依R-OBJ-01(`isenum` 判定、`Number` 轉值,與mode、`usePCA` 無關).
- **盤點指令**: `git grep --no-index -nE "isenum|iseint" -- src` 應只出現在 `WClusterCheckMat.mjs`(`isenum`: `numAt`,供純矩陣、物件列、兩種bitset之各格共用,R-MAT-01)、`WEmeans.mjs`(opt)、`WClusterUtil.mjs`(`flattenMat`)、`phiBitset.mjs`(`iseint`: `funDistIndex` 之數字字串索引; R-PHI-01)、`pamMedoids.mjs`(`iseint`: `k`; `n` 經 `chkValue`; R-KM-01)與各檔之註解; 不得自寫等價之數字檢測. `git grep --no-index -nE "isPlainObj|plainKind|Object\.getPrototypeOf" -- src` 應為空(opt之判型一律經 `getOptReader`,不得有自寫之原型判定,亦不再有 `isPlainObj`).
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
