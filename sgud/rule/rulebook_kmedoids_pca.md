# 規則帳本:k-medoids、phi距離與PCA

本檔為 `rulebook.md` 之分冊(2026-12-30 起,只搬移),總說明與索引見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依索引找到所在之檔.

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
| 實作 | `src/pamMedoids.mjs`(`pamBuild`、`nearestTwo`、`pamSwap`、`pamCore`、`distMatrixOf`; 距離方陣為列優先之 `Float64Array`, 每對只呼叫 `funDist` 一次)、`src/claraMedoids.mjs`(抽樣: wsemi `randomIntsNdpRange(0, n − 1, m, { random })`, 部分 Fisher–Yates, `m = n` 時為全排列〔2027-01-01 起, 原自寫之 `sampleWithout` 已移除; 3,240 案〔點數 1～300 × 群數 × 樣本數 × 給與未給 `seed`〕之結果、`funDist` 之呼叫序列與取亂數次數皆同〕; `assignAll`; `uniformOf`: 亂數 `makeRng(seed).u32() / 2^32`, 與 `WClusterUtil.mjs` 之 e-means 同一產生器) |

- **規則**:
  1. BUILD 恰取 k 個中心(增益為 0 亦照加); 同分(浮點值恰相等)一律取序號小者(BUILD 之第 1 個中心: 距離和嚴格較小者; 其後: 增益嚴格較大者; SWAP: 降幅嚴格較大者, 依非中心之序號、再依中心之位置); 各點歸於最近之中心, 同距取中心於 `medoids` 之位置小者.
  2. SWAP 之停止: 最佳交換之降幅 ≤ tol(預設 `1e-12`, 絕對量; 降幅恰等於 tol 亦停)即停; `maxIter`(預設 100000)為交換輪數之上限, 0 為只做 BUILD.
  3. `funDist(i, j)` 只以 i ≠ j 呼叫; `pamMedoids` 每對一次(i < j; 結果同時作為 (j, i)), `claraMedoids` 於各組樣本與指派時可能重複呼叫同一對; 各點至自身之距離恆為 0. 距離須對稱: 不檢查(要檢查須每對多呼叫一次), 不對稱時結果無意義; 公開文件寫為「不檢查」, 不得寫成會拋錯. 回傳須為非負之有限數(`number`), 否則拋 `invalid funDist(i, j): must return a non-negative finite number`(只帶索引; 判準與訊息只在 `checkDist` 寫一份). **`WCluster.cluster` 之 `funDist(t1, t2)`(`mode: 'k-medoids'`)同此判準與訊息**(2026-12-29,cl1753; 原不檢,`NaN` 等寫入距離矩陣而靜默分群): `fasterPAM` 於建距離矩陣時逐對檢測,`simple` 於每次呼叫時檢測(該後端亦以同一列呼叫,其值同樣被使用故一併檢測),訊息之 `i`、`j` 為列之索引; 極小之負捨入值(如 `-1e-17`)亦拒,使用端以 `Math.max(0, d)` 處理. **距離之總和(2026-12-30,cl1910,主控裁定)**: `cluster` 之兩種後端皆先經 `eachPairDist` 走訪全部列對(i < j)各一次並累加,總和不是有限數(含內建歐氏距離平方溢位)即拒收: 自訂 `funDist` 者 `invalid funDist: must return distances whose sum is finite`,內建者 `invalid data: must give distances whose sum is finite`(原: 後端比較候選中心所用之差為 `NaN`,比較恆不成立而換入較差之中心,靜默分錯群); 只查上三角之總和即足夠: 後端之各累加量之各項皆為相異列對之距離,不大於此總和(測試以同一組距離乘上 2 之冪而總和達最大值之一半以上者核對結果不變); 單一距離無效者先以帶索引之訊息拒收; `simple` 因此對每對多呼叫一次 `funDist`. 各點之距離和皆超過浮點可表示範圍, 或 CLARA 之全體總距離溢位, 拋 `invalid funDist: must return distances whose sum is finite`(不得輸出無效之中心).
  4. 輸入: `n` 為正整數(`chkValue` 之 `N2`)、`k` 為 1 至 n 之整數(數字或數字字串, `iseint` 判定後轉值, K4; 不用 `chkValue`: 其訊息會帶出 `n` 之值), `funDist` 為函數(`chkValue` 之 `F1`), 皆為一般參數(K2), 無效即拋固定訊息(V19、V20); 空輸入(`n` 為 0)與 n < k 拒收.
  5. opt 經 `getOptReader`(R-OPT-01): `seed`(`claraMedoids`)為嚴格鍵(決定可重現性; `rd.strictInt`, 安全整數; 未給則用 `Math.random`); `nSamples`、`sampleSize`(不小於 k, 大於 n 者取 n; 預設 40 + 2k)、`maxIter`、`tol` 為一般執行參數(K3: 無效即取預設, `opt.debug` 時固定詞彙警告). `claraMedoids` 有嚴格鍵 ⇒ 非一般物件之 opt 拒收; `pamMedoids` 無嚴格鍵 ⇒ 視為未給.
  6. 回傳之 `medoids`、`assign` 為一般陣列; `assign[i]` 為所屬之中心於 `medoids` 之位置. 重複點使相異位置少於 k 時, 位置靠後之中心可能沒有任何點歸屬.
- **獨立參考解與對抗案例**(`test/pamMedoids.test.mjs`、`test/claraMedoids.test.mjs`): 窮舉之最佳解(n ≤ 9; k = 1 時相等、其餘不低於, 並以只做 BUILD 驗對照之鑑別力)、區域最佳(任一單一交換不降超過容許)、原始 PAM 之逐候選重算之對照實作(中心含次序、交換次數逐一相同; 另以整數距離使同分大量出現而逐一核對同分取法)、`tol` 恰等於降幅之邊界、距離和溢位、內附 `pam`/`pam_build` + `fastpam1` 於一般位置之資料之中心集合與總距離相同、依定義另寫之 CLARA(中心、群號、各組總距離逐位相同)、sampleSize ≥ n 時 = 以排列重排之 PAM(逐位)且總距離同全體之 PAM(並驗同分之例確實出現); 退化: 全部點相同(k = 1、3、n)、重複點多於群數(與內附 `pam_build` 之少取對照)、k = 1、k = n、n = 1、距離全同分、尺度 1e-13 之距離與 tol、n < k、空輸入、`funDist` 回傳 NaN / 負 / Infinity / 字串 / 包裝物件、由任意起始中心之 SWAP 與逐候選重算之對照逐一相同(含「換出之中心其後換回」)、極小之距離(1e-20)、`seed` 之均勻數逐位等於 mulberry32、給與未給 `seed` 對 `Math.random` 之取用、`tol` 與 `nSamples` 之傳至各組.
- **站點全集與盤點指令**: 使用者之 `funDist` 之呼叫共 3 處,皆經 `checkDist`(`git grep --no-index -n "checkDist(funDist(" -- src` 恰 3 行: `pamMedoids.mjs` 之 `distOf`〔`pamMedoids`、`claraMedoids` 之全部呼叫皆經之〕、`WClusterMat.mjs` 之 `eachPairDist`、`kMedoidsSimple`); 內附 `src/k-medoids` 只收距離矩陣,不呼叫距離函數(`git grep --no-index -niE "funDist|distanceFn|metric" -- src/k-medoids` 應為空); 距離和溢位之拒收 2 站(`git grep --no-index -n "throw new Error(MSG_SUM)" -- src/pamMedoids.mjs src/claraMedoids.mjs` 恰 2 行: `pamBuild`、`assignAll`); `cluster` 之總和檢查 1 站(`git grep --no-index -n "eachPairDist(" -- src` 恰 3 行: 定義與兩後端各1處); SWAP 之停止條件 1 站(`git grep --no-index -n "bestD >= -tol" -- src/pamMedoids.mjs` 恰 1 行); 亂數之來源 1 站(`git grep --no-index -n "uniformOf" -- src/claraMedoids.mjs` 見定義、呼叫與匯出). 變異: 新三檔之存活者皆為等價(2026-12-07 之 mutcheck, 摘要見 `sgud/state/state.md`). `cluster` 之檢測之測試: `test/unit-funDist.test.mjs`(12 種無效回傳值 × 兩後端 × `usePCA` 真假,與 `pamMedoids`、`claraMedoids` 同訊息; 僅一對無效時之索引; 有效值與 `funDist` 自身之拋錯不變; 總和溢位與內建歐氏距離溢位之拒收). 檢測之耗時(中位數): `fasterPAM` 600 列之逐維 Jaccard 70.4 → 70.3 ms, `simple` 120 列 405.3 → 449.2 ms(含每次查兩列之索引).
- **使用端回報之驗證**(Gitea #316, 2026-12-07; 本庫無該資料, 未複驗): `phiBitset` + `claraMedoids`(nSamples 5、sampleSize 3000)之 6 組分群, 中心(含次序)、全體總距離、各組總距離與群號皆與其原實作逐位相同. 本庫收件時改停止條件為「降幅 ≤ tol」, 只在降幅恰等於 tol 時與原稿有別; 本庫另以整數距離之暴力參考解核對(PAM 6,750 組、CLARA 2,125 組全同).
- **已知限制**: `tol` 為絕對量(距離之尺度遠大於 1 時須依尺度給); `pamMedoids` 與 `cluster` 之 `fasterPAM` 建 n² 之方陣(8·n² 位元組,n = 10,000 約 0.8 GB,時間亦隨平方成長; 大資料用 `claraMedoids` 或 `e-means`); 內建歐氏距離於兩列各欄之差小於約 1e-162 時平方下溢為 0(差約 1e-165 以下者全數成為 0),該等列視為重合而可能分錯群(1e-160 正常; 不改: 真實資料不出現此尺度,可先縮放); 不由 `WCluster` 預設物件匯出、無 Web Worker 版(以檔案路徑匯入, 同 `jaccardBitset`).
- **判準**: 已套.

## R-PHI-01 `phiBitset` 之 phi 距離

- **依據**: 跨套件規格〈函數歸屬與數值計算來源〉(0/1 向量之相似度為分群之距離, 與 `jaccardBitset` 同類, 歸本庫); 〈輸入參數之檢測機制〉K4、K5、N2、V19、V20(同 R-JB-01).
- **外部套件之查核**: `jaccardBitset`(本庫)為 Jaccard 而非相關(兩列皆常為 1 者 Jaccard 近、phi 不近), 不合; w-statistic 之相關函數為逐元素之浮點累加(不打包位元、非 0/1 專用之整數次數式; 其速度於本用途未實測), 使用端之分群須與其原實作之次數式逐位相同(浮點累加之次序不同即可能差末位, 而 CLARA 之中心取決於距離之大小次序); 故以次數式自寫, 並以兩段式之皮爾森相關為獨立參考解(誤差 ≤ 1e-12), 另以 BigInt 之精確值核對次數式(4 萬組、位數至 6 千萬, 最大差 2.2e-16).
- **三層表**: 定義 = 兩 0/1 列之皮爾森相關(phi 係數), 距離 1 − phi; 演算法 = 次數式 (N·n11 − n1·n2) ÷ sqrt(n1·(N − n1)·n2·(N − n2))(各項為整數, N ≤ 2^26 時分子精確); 實作 = 位元打包(每 32 位一個 word, 一般陣列)+ `popcount32`(與 `jaccardBitset` 共用), `funDistIndex` 預先算好各列之 1 之位數.
- **規則**: 元素之判定同 R-JB-01(`isenum` + `Number`, 只收 0、1; 訊息 `invalid rows[i][j]: must be 0 or 1`); 列須為陣列或型別陣列(非 `DataView`)、等長、`length` 合法、不小於實際長度且只讀一次(與 `jaccardBitset` 共用 `arrLenOf`、`rowOf`,R-MAT-01 規則2b、2c); 某列全 0 或全 1(分母為 0)者 phi 記 0(距離 1, 與自身亦然 —— 自身之距離由分群函數以索引判為 0); 結果夾於 [−1, 1](分母大於 2^53 時捨入可使未夾之值為 ±1.0000000000000002 等, 測試有實例); 同因, 位數約 2 萬以上時內容相同之兩列之距離可能為 1.1e-16 而非恰 0(已知限制, 不改算式次序); `funDistIndex` 之索引收數字或數字字串(轉值後使用), 超出範圍或其他種類拋固定訊息; `funDist` 之引數須為同長之打包列(逐元素不檢, 同 `jaccardBits`). 回傳之 `data`(打包列)供 `funDist` 使用, 回傳後改動者其後之距離不保證(`funDistIndex` 用預先算好之各列之 1 之位數, 兩函數可得不同之值); 只於 README 與 JSDoc 寫明, 不複製(2026-12-29 主控裁定: 不改行為).
- **測試**: `test/phiBitset.test.mjs`(已知小案例、兩段式之皮爾森相關之對照〔位數 1 ~ 257、含全 0 / 全 1 之列〕、次數式之次序逐位、活躍度 0、列長 0、空陣列、2 位之列(分母恰為 1)、無 1 之列之打包、夾值〔先驗未夾者超出〕、型別陣列 / 數字字串逐位相同、經 `WCluster.cluster` 之純度、輸入檢測). 夾值於公開函數層未另設案(超出 [−1, 1] 之例需位數數千萬; 兩距離函數皆只經 `phiOfCounts`).
- **站點全集與盤點指令**: 距離之算式唯一經 `phiOfCounts`(`git grep --no-index -n "phiOfCounts(N, " -- src/phiBitset.mjs` 見定義與 `funDist`、`funDistIndex` 兩呼叫); 元素之判定 1 站(`git grep --no-index -n "numAt(" -- src/phiBitset.mjs` 恰 1 行).
- **判準**: 已套.

## R-PCA-01 PCA之秩、門檻與溢位(2026-12-30,cl1910)

- **依據**: 主控裁定(使用端以 `usePCA` 之預設值對兩欄完全相關之資料分群,靜默分錯群): 近零成分之得分記0、照常分群,不拒收; 滿秩資料之輸出逐位不變. 跨套件規格〈函數歸屬與數值計算來源〉(成熟外部套件優先,不自寫分解).
- **三層表**: 定義 = 置中(`scale` 為 `true` 時另除以樣本標準偏差)後矩陣之主成分得分; 演算法 = NIPALS(逐成分冪次迭代並扣除)為主,SVD 為備援; 實作 = `ml-pca` 之 `method: 'NIPALS'`、`'SVD'`(`src/WPCAMat.mjs` 只包裝,不自寫分解).
- **`ml-pca` 之NIPALS之缺陷(本規則所處理者)**: ①秩用盡後之殘差恰為0時得 `NaN`(0除以0),為捨入雜訊時得任意方向,而得分係以**原標準化資料**乘該方向,故可與真實成分一樣大; ②起始向量取殘差之首欄,該欄已被前面之成分解釋完(各欄恰不相關,如方格資料; 或首欄為常數而不縮放)即得 `NaN`,雖秩尚未用盡; ③僅1列時樣本標準偏差無定義.
- **規則**:
  1. 有效成分: 平方和(NIPALS 之特徵值; SVD 之特徵值乘以列數減1)大於門檻 = `Number.EPSILON` × 置中縮放後矩陣之平方和. 門檻為相對量,與資料之單位無關. 依據: 相對大小為 r 之成分,NIPALS 得分之誤差約為 ε÷r(實測 r = 1.25e-8 時誤差 4.1e-8、成分本身 2.9e-8; r = 1.25e-7 時 6e-9 對 2.9e-7),記0之誤差為 r 本身,兩者於 r = √ε ≈ 1.5e-8 相等: 低於此者記0較準,高於此者照算較準. 完全相關之雜訊之相對大小實測至多 1.4e-14(偏移 1e6 倍時 7.6e-11).
  2. 所求之成分全部有效(滿秩) ⇒ 原樣回傳 NIPALS 之得分(逐位同改前). 否則以同套件之 SVD 求秩: 秩大於 NIPALS 之有效成分數(中斷) ⇒ 全部改取 SVD 之成分; 否則保留 NIPALS 之有效成分. 其後之成分得分一律恰為0.
  3. 各列皆相同(含僅1列) ⇒ 各成分得分為0(置中後恆為0); 僅1列者三種mode於 `kNumber: 1` 皆得1群, 故不另設說明訊息. 相異位置少於 `kNumber` 者亦照常分群.
  4. 平方和或(縮放時)任一欄之標準偏差不是有限數(值之差約 1e154 以上) ⇒ 拒收 `invalid data: must have a finite variance for PCA`(原得 `NaN` 而靜默分錯群,或該欄縮放後恆為0而被靜默略去).
  5. 縮放時各列皆同值之欄先略去(`takeVaried`,以值是否相等判定): 置中後恆為0,不影響任何成分; 原由 `ml-pca` 以 `Cannot scale the dataset (standard deviation is zero at index N)` 拒收. 無此種欄之資料原樣交給 `ml-pca`(逐位不變); 不縮放者照用全部欄. 不用 `ml-pca` 之 `ignoreZeroVariance`: 其 `means` 不隨略去之欄縮短而與 `stdevs` 錯位,全部欄皆略去時亦無法計算,且會靜默略去下列之欄. 值不全相同而差小至平方後為0(約小於 1e-162)之欄仍由 `ml-pca` 以上列訊息拒收(明確報錯).
- **降維後之分群與何者相同**(2026-12-31,ir1995): `nCompNIPALS` 不少於獨立之欄數時,PCA 只旋轉標準化後之資料,故比較對象為「先將各欄標準化(減平均、除以標準差)之資料以 `usePCA: false` 分群」; 與未標準化之原資料以 `usePCA: false` 分群者,只在全部欄彼此相依時才必然相同(另有獨立欄者,標準化使各欄權重相同而可不同). 實測(隨機資料,8～47 列,四種欄之組成各 300 組): `k-means` 1,200 組皆同; `k-medoids` 不同 9 組(兩個同等好之交換由捨入決定); `e-means` 於 `unusedThreshold: 0` 時 1,200 組皆同,大於 0 時復活使少數不同,且其預設依降維後之維度而異(比較時須明給). 公開文件照此寫,不寫「與 `usePCA: false` 相同」.
- **資料只有一欄**: `nCompNIPALS` 之預設 2 大於欄數,`usePCA: true` 時不論列數與 mode 皆拒收,須給 `nCompNIPALS: 1` 或 `usePCA: false`(預設值不改; README 與 JSDoc 已載).
- **站點全集**: `src/WPCAMat.mjs` 1處(`WCluster.PCA` 與 `cluster` 之 `usePCA: true` 皆經之). 盤點: `git grep --no-index -n "new PCA(" -- src` 恰2行(NIPALS、SVD),皆在 `WPCAMat.mjs`.
- **獨立參考解與對抗案例**(`test/unit-pcaRank.test.mjs`): 相關矩陣之特徵值以測試檔自寫之 Jacobi 法計算(並與 `ml-pca` 之 SVD 互證),另驗不變量「取全部成分時任兩列之距離不變」; `b=a`、`b=100a`、`b=-a`、`b=1.8a+32`、`b=a/3`、三欄中兩欄相關、列數少於欄數、方格資料、常數欄、全同值、僅1列、門檻兩側、單位縮放 1e±12、溢位、同值欄之位置與值(5、0、0.1、-123.456、1e200)、全部欄同值; 列數 6～11 各 400 組 × 四種比例 × 三種mode 之劃分與 `usePCA: false` 相同; 相依欄另加獨立欄者,150 組 × 兩種組成 × 成分數 2、3 × 三種mode 之劃分與測試檔自行標準化後以 `usePCA: false` 分群者相同,並斷言與未標準化者確有不同; 滿秩 列數 3～50 × 欄數 2～8 與直接呼叫 `ml-pca` 逐位相同.
- **已知限制**: 首欄恰與變異最大之方向正交時,NIPALS 所得之第1成分可能不是變異最大者(`nCompNIPALS` 小於維度時影響所取之成分; `ml-pca` 之既有行為,為維持有效輸入逐位不變而不改).
- **判準**: 已套.
