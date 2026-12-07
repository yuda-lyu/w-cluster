# 狀態(現況)

只記現況,不寫過程(過程見 `sgud/exp/experience.md`). 規則藍圖見 `sgud/rule/rulebook.md`.

## 功能現況

| 功能 | 狀態 | 規則帳本 | 測試/指令 |
|---|---|---|---|
| `WCluster.PCA` | 既有; 有效輸入之輸出未動; opt改經 `getOptReader`(無嚴格鍵: 非一般物件之opt整份視為未給,`opt.debug` 警告) | R-OPT-01 | `test/PCA.test.mjs`、`test/unit-optRead.test.mjs` |
| `WCluster.cluster` mode `k-means`(ml-kmeans)、`k-medoids`(FasterPAM/simple) | 既有; 有效輸入之輸出未動; opt改經 `getOptReader`: `kNumber`、`seed`(僅k-means)為K3例外(給了而無效即拒; 第951項④起以 `rd.strictInt` 讀取並轉值),非一般物件之opt拒收 | R-EM-03、R-OPT-01 | `test/kMeans.test.mjs`、`test/kMedoids-*.test.mjs`、`test/jaccardBitset.test.mjs`、`test/unit-optRead.test.mjs` |
| `nCompNIPALS`(PCA 降維後之維度; `WCluster.PCA`、`WCluster.cluster` 於 `usePCA: true`; 2026-12-06 第951項④續,CL3) | 完成: 以 `rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')` 讀取(`WClusterCore.mjs`、`WPCAMat.mjs` 各一處): 正整數(數字或數字字串,轉換後使用); `0`、負數、非整數、非數字字串、`Infinity`、`NaN`、布林等視為未給而取預設2,不報錯(K3),`opt.debug` 固定詞彙警告; 有效正整數之輸出逐位不變; 超過資料維度仍拒收(沿用) | R-EM-03(再修訂)、R-OPT-01 | `test/unit-nComp.test.mjs`(7案)、`test/unit-optRead.test.mjs`(警告詞彙); 變異 M77、M80、M99~M103 |
| 物件陣列(ltdt)之有效欄位與取值(`src/WClusterCore.mjs` `getEffMat`; 2026-12-06 第951項④,下游盤查wr1206之CL1、CL2) | 完成: 有效欄位 = 每列皆有且每格為有效數字(`isenum`),檢測後以 `Number` 轉值(每格只讀一次); 欄名 `length` 可用; 各列欄集合不一致只取各列皆有之欄、不錯位; 非有效數字之值整欄略過且與位置無關; 無有效欄位拒收 `data has no effective numeric column`; 三mode、`usePCA` 真假行為一致; 有效數值輸入之結果逐位不變(L3 821/821); 純矩陣輸入不經此(見已知缺口) | R-OBJ-01 | `test/unit-objRows.test.mjs`(15案); 變異 `node test/tools/mutate-eMeans.mjs` M82~M90、M98 |
| `jaccardBitset`/`packBits` 之位元判定(`src/jaccardBitset.mjs`; 第951項④,CL6) | 完成: 位元為 `isenum`+`Number` 判定之0或1(`'0'` 為0位元、不再被當1); 布林與其他值(`true`、`null`、`2`、`'x'` 等)拋 `invalid rows[i][j]: must be 0 or 1`(K5、N2); 0/1數字列之輸出逐位不變 | R-JB-01 | `test/jaccardBitset.test.mjs`(新增5案); 變異 M91~M96 |
| `pamMedoids`、`claraMedoids`(`src/pamMedoids.mjs`、`src/claraMedoids.mjs`; 以距離函數 `funDist(i, j)` 之 PAM 與 CLARA; 2026-12-07 擴充案, 使用端需求 Gitea #316) | 完成(待發布): BUILD 恰取 k 個、同分取序號小者、SWAP 降幅 ≤ tol(1e-12)即停; CLARA 之 `seed` 為嚴格鍵(`makeRng` 之 32 位元輸出 ÷ 2^32); 距離和溢位拒收; 使用端回報其資料與原實作逐位相同(本庫未複驗); 不由 `WCluster` 預設物件匯出(以檔案路徑匯入) | R-KM-01、R-OPT-01 | `test/pamMedoids.test.mjs`、`test/claraMedoids.test.mjs` |
| `phiBitset`(`src/phiBitset.mjs`; 0/1 列之 phi 距離 1 − phi, 位元打包 + `popcount32`; 2026-12-07 擴充案) | 完成(待發布): `funDist`(打包列)與 `funDistIndex`(索引, 收數字字串); 分母為 0 者 phi 記 0、夾於 [−1, 1]; 位元判定同 R-JB-01 | R-PHI-01 | `test/phiBitset.test.mjs` |
| `WCluster.cluster` mode `e-means`(EMA小批次k-means,論文arXiv:2611.09501之JavaScript移植,純CPU單執行緒) | 完成 | R-EM-02、R-EM-03、R-EM-04 | `test/unit-eMeans.test.mjs`(88案); 變異證明 `node test/tools/mutate-eMeans.mjs`(105項全被殺,含第951項新增之M82~M98、第951項④續新增之M99~M103) |
| 全部入口之opt(本身之狀態與各鍵)經wsemi `getOptReader` 讀取(規格V4丙、V11、K3與其例外; 2026-12-02 第795項,取代 `isPlainObj` 閘門與lodash `get`) | 完成: 有嚴格鍵之入口(`WCluster.cluster`: `kNumber`、`seed`; `parseOpt`/`resolveRecipe`/`emeans`: `seed`)對非一般物件之opt(含已撤銷之物件與函數Proxy)拒收 `invalid opt: must be a readable object`; 無嚴格鍵之入口(`WCluster.PCA`)視為未給; 一般之鍵讀取拋錯視為未給; 每鍵只讀一次、只讀自有屬性; `opt.debug`/`opt.funLog` 於公開入口生效並轉傳給 `parseOpt`; `lloyd`(評測對照組)刻意不套 | R-OPT-01、R-EM-04 | `test/unit-optRead.test.mjs`(15案)、`test/unit-eMeans.test.mjs`(新增與改寫約10案); 變異M20、M28、M30、M31、M38、M39、M43、M50、M51、M60~M81 |
| e-means之 `opt.init`(`'random'`預設/`'k-means++'`, 貪婪k-means++, 本庫新增, 非論文作法) | 完成(預設仍 `'random'`, 是否改預設待裁示) | R-EM-08 | 同上(「e-means: init選項」8案、API 2案、Lloyd 區 `initKMeansPP` 與 `init: 'kmeans++'` 4案; 變異M43~M59) |
| 共用最近中心核心 `src/WClusterNearest.mjs`、小工具與復活分裂與貪婪k-means++初始化 `src/WClusterUtil.mjs` | 完成 | R-EM-01、R-EM-08 | 同上 |
| Lloyd k-means對照組 `src/WClusterLloyd.mjs`(僅供評測與測試,不由WCluster匯出; `initKMeansPP` 自Util匯入並再匯出) | 完成 | R-EM-01、R-EM-06 | 同上 |
| e-means評測 `toolg/evalEmeans/`(資料產生、設定表、執行器、報告彙整、記憶體量測、初始化比較)與 `REPORT.md` | 完成(11組合成資料,5~8 seeds; 初始化比較同11組,5~24 seeds,另4組小資料100~200 seeds) | R-EM-06、R-EM-08 | 重跑指令見規則帳本 R-EM-06 |

## e-means評測現況(摘要; 完整數據見 `toolg/evalEmeans/REPORT.md`)

- 以同一核心、同一組初始中心比較Lloyd@25: e-means約1~3個走訪即達Lloyd@25之測試誤差(論文1.4~2.6),距離計算次數少8.3~25倍以上,每走訪CPU成本為Lloyd之1.03~1.2倍(計算量大之設定),CPU時間少約4~19倍. 結論: 加速來自演算法本身,與GPU無關.
- 不成立處: 分離型混合資料上Lloyd(k-means++)@25之誤差低於e-means; 小k、小n、低維增益小; 規模遠小於論文; 資料皆為合成.

## e-means初始化(`init`)評測現況(摘要; 完整數據見 `toolg/evalEmeans/REPORT.md`〈e-means之初始化〉)

- 結論: k-means++ 對 e-means 部分有效, 已添加為選項(預設仍隨機). 品質: 大資料分離型6組中4組顯著較佳(測試誤差低5.0%~8.1%, T=5), 小資料落入局部解之比例 31%->0%、40%->0%、56%->6%、97%->34%; 不劣化: 無結構與重疊資料差異-0.03%~+0.09%(雜訊內); 成本: 初始化約3.6~7.0個走訪之距離計算, 總距離計算次數為Lloyd(隨機)@25之0.34~0.48倍, CPU時間0.65~0.85倍(未達事先定之0.5門檻), 為隨機e-means之2.5~4.0倍; 對Lloyd(k-means++)@25之CPU時間0.45~0.53倍且誤差相同或較低(11組中10組).
- 適用條件(README已載): 群分離明顯之資料(小資料、中等資料, 或分離明顯且k為數十以上); 無群結構、重疊、n/k很大之低維、k很小者無益.

## 已知缺口與待辦

- **待裁示**: `init` 預設是否改為 `'k-means++'`(數據見上與 `REPORT.md`; 取捨為CPU加速由約4~20倍降為約1.2~1.5倍, 換得群分離明顯資料較不易落入局部解).
- `initKMeansPP` 之距離迴圈未用最近中心核心之dot技巧與分塊, 每次距離計算之CPU時間約為Lloyd(含指派與更新之平均)之1.8~2.7倍(11組評測之 `initCpuMs/initDist` 對 Lloyd@25 之 `cpuMs/dist`; `init: 'k-means++'` 之CPU比因此高於距離次數比); 若要降低須改該共用函數且保持Lloyd對照組之輸出逐位不變(本輪未做, 屬效能優化而非需求).
- `init: 'k-means++'` 於n很大(百萬列以上)未驗證: `initKMeansPP` 配置4個長度n之Float64Array(約32n位元組)並做 (2+ln k)*k 次全資料掃描.
- opt之讀取(R-OPT-01)已無待裁示項. 刻意不套(帳本站點表): 評測對照組 `WClusterLloyd.lloyd` 與 `emeans` 之內部選項(`stats`、`initRows`、`initCentroids`)仍直接讀取.
- **已知限制(第951項④、④續評估,待裁示另輪)**: ① CL3 已於第951項④續改(`nCompNIPALS` 見功能現況); 仍存: 有效值超過資料維度時拒收之訊息 `nCompNIPALS[N] is more than the dimension[D] of data` 回顯 `N`(K9 既有缺口,未動); ② CL7: 純矩陣輸入與 `WCluster.PCA` 之資料元素不檢測、不轉值(物件陣列不受此限); ③ CL5、CL8~CL12、CL14 為D類(帳本或移植碼,不改; CL8 含 `WClusterMat.mjs:204-208` 對 Core 已嚴格檢測之 `kNumber` 之內部重檢); CL13 待wsemi `chkValues`(第920項).
- 破壞性變更(尚未發布,README〈Breaking changes〉已載): ① 物件陣列(ltdt)之欄位篩選與取值(見功能現況,缺陷情境才改變結果: 欄名 `length`、數字字串欄、`'0x10'`/`Infinity` 欄、缺欄之列、標記字串位置、無有效欄位); ② `jaccardBitset` 對布林與其他真假值改為拒收; ②之二 `nCompNIPALS` 為 `0`、負數、非整數(原取整)、`'0x3'`、`Infinity` 等改為取預設2(原拋第三方訊息或靜默取整); ③ `kNumber`、`seed` 給了而無效改為拒收(原改用預設/隨機,k-means/k-medoids原對 `3.7` 取整、`'0x3'` 視為3); `WCluster.cluster` 對非一般物件之opt改為拒收(原共用鍵照讀); `WCluster.PCA` 對之視為未給; 存取器拋錯之鍵視為未給(原拋錯); 發布(版號、`dist/`)由套件擁有者之自動化流程處理.
- e-means路徑之輸入檢測限於e-means自身: 純矩陣輸入之預設PCA前處理(`usePCA: true`)沿用既有行為,矩陣內之數字字串須 `usePCA: false`(PCA之 `scale`、Core之 `usePCA` 之判準未改,僅改讀取方式與增加 `opt.debug` 警告; `nCompNIPALS` 自第951項④續起依R-EM-03之再修訂); 物件陣列之欄位篩選與取值自第951項④起依R-OBJ-01(數字字串欄已轉值,不受此限).
- 最近中心之距離以 `|c|^2 - 2x·c` 比較(與Faiss同法),已由 `kEmeans` 置中與限定資料絕對值<=1e100緩解; 內部直接呼叫者須自行確保資料已置中(見R-EM-01).
- 未驗證: 論文規模(百萬至百億列)之行為; 真實嵌入資料(無授權可查證之公開資料集納入); 瀏覽器端(UMD/web worker)之 `mode: 'e-means'`(未重建 `dist/`,未實跑).
- **`package.json` 之 `main` 指向 `dist/w-cluster.umd.js`,發布前須重建**(舊 `dist/` 不認得 `mode: 'e-means'`,會因既有之「未知mode改用k-medoids」而靜默跑k-medoids); 發布與建置(`dist/`、`docs/`、版號)由套件擁有者之自動化流程處理,本輪未動.

## 最近一次驗證

- 日期: 2026-12-07(PAM、CLARA、phi 距離之擴充,Gitea #316),套件版本 1.0.99 未改版號,相依 wsemi 1.9.106. 全套 `npm test`(連跑3次): 235 passing(既有183 + 新三檔52), 0 failing, 0 pending. 新三檔之變異(主控 mutcheck 工具): killed 535/592、survived 57、timeout 0,存活者皆判為等價(6,723例之差分比對 0 項不同). 超大稀疏列之 `flattenMat` 案(`test/unit-eMeans.test.mjs`)之結果取決於機器能否配置約64 GB(本機配置失敗而綠),見 `sgud/feedback/feedback.md` #21.
- 前次(2026-12-06,第951項④續,CL3),套件版本 1.0.97 未改版號,相依 wsemi 1.9.104. 全套測試 `npm test`: 183 passing(前輪176 + `unit-nComp` 7), 0 failing, 0 pending; `unit-nComp` 7案中3案修前紅(K3 無效值取預設、`'0x3'` 類取預設、`opt.debug` 警告詞彙),4案為行為不變之守門(修前即綠); `unit-optRead` 2案之警告詞彙改寫後對改前版紅; 新舊對拍(L3)1234案: 有效輸入 965/965 逐位相同、無效之opt 137/137 拒收訊息逐字相同、缺陷情境 132案中75案不同(其餘57案: 前輪既有之30案兩邊同為前輪成果、nCompNIPALS 專項之 `usePCA: false` 17案與 `1.5`/`'1.5'` 10案結果本即相同); 套件自有變異 105/105 被殺.
- 前輪(第951項④,1.0.97): 全套 176 passing(既有156 + 物件陣列15 + `jaccardBitset` 新增5), 0 failing, 0 pending; 新增20案對改前版鏡像15案紅(物件陣列11案: CL1 6案、CL2 2案、`-0` 原值、無有效欄位、K4每格只讀一次各1案; `jaccardBitset` 4案)、5案修前即綠(合成資料鑑別力、欄序2案、CL4之 `seed` 為 `-0`、有效位元打包不變,皆為「行為不變」之守門)、改後全綠; 新舊對拍(L3)964案: 有效輸入 821/821 逐位相同、無效之opt 113/113 拒收訊息逐字相同、缺陷情境 30/30 不同(工具自證與4種植入變異皆被偵測).
- 前次(2026-12-02,第795項,1.0.92): 156 passing(既有53 + e-means 88 + opt讀取15); 變異83/83被殺; L3 279案(有效輸入180案)逐位相同(R-OPT-01).
