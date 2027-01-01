# 規則帳本

本檔為套件設計與開發階段之規則帳本,為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.

## 分冊索引

2026-12-30 起依類型分冊(只搬移,條號、節號、標題與內容不變).他處所引之「rulebook.md 之某條」依下表找到所在之檔.新增時編號續用、寫入所屬分冊,並更新本表.

| 檔 | 內容 | 條號或節 |
|---|---|---|
| `rulebook.md`(本檔) | 索引與已知限制 | 〈索引〉、〈已知限制〉 |
| `rulebook_emeans.md` | e-means 之演算法、API形狀、輸入檢測、評測與授權(R-EM-01～R-EM-08) | R-EM-01～R-EM-08 |
| `rulebook_input.md` | opt 之讀取、物件陣列、純矩陣與 0/1 列之檢測與轉值(R-OPT-01、R-OBJ-01、R-MAT-01、R-JB-01) | R-OPT-01、R-OBJ-01、R-MAT-01、R-JB-01 |
| `rulebook_kmedoids_pca.md` | 以距離函數之 k-medoids、phi 距離、PCA 之秩與溢位(R-KM-01、R-PHI-01、R-PCA-01) | R-KM-01、R-PHI-01、R-PCA-01 |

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
| R-EM-08 | e-means之初始化選項 `init`('random'預設/'k-means++'), 貪婪k-means++只有一份實作 | 已套(預設維持random,主控 2026-12-15 裁示) |
| R-OPT-01 | 全部入口之opt(本身之狀態與各鍵)一律經wsemi `getOptReader` 讀取(規格V4丙、V11),不自寫判型; `kNumber`、`seed`(`rd.strictInt`,第951項起; 原 `rd.strict` 加 `Number`)與 `mode`(`rd.strictEnum`)、`usePCA`(`rd.strictBol`)、`funDist`(`rd.strictFun`)(2026-12-15 cl1208 起)為K3例外; 有嚴格鍵之入口對非一般物件之opt拒收,無嚴格鍵者視為未給; 業務鍵以 `keys` 預讀,先於 `debug`、`funLog`(V11; `WCluster.cluster` 之模式專用鍵為例外) | 已套(2026-12-02 第795項最末輪,2026-12-15 增3鍵,2026-12-29 增 `keys` 預讀; 評測對照組 `lloyd` 刻意不套) |
| R-OBJ-01 | 物件陣列(ltdt)之有效欄位與取值: 有效欄位須每列皆有且每格為有效數字(`isenum`),檢測後以 `Number` 轉值使用且每格只讀一次(K4); 不以lodash `each`/`values` 對資料列走訪(`length` 欄名); 各列欄集合不一致只取各列皆有之數值欄; 無有效欄位(含有空物件列者)拒收 | 已套(2026-12-06 第951項④; 空物件列 2026-12-29) |
| R-MAT-01 | 純矩陣(mat)輸入之各列等長、各格 `isenum` 判定後 `Number` 轉值(每格只讀一次),只在 `checkMat` 實作一份,`WCluster.cluster` 之mat路徑與 `WCluster.PCA` 共用; 三mode、`usePCA` 真假一致; 僅1列者亦得帶位置之訊息; 不改寫使用端資料,各列於呼叫當下取定,`gltdt` 為該等原列之同一參照 | 已套(2026-12-15 cl1208; 2026-12-29 cl1753 修訂) |
| R-JB-01 | `jaccardBitset`/`packBits` 之位元以 `isenum`+`Number` 判定為0或1(K4),布林與其他值拋錯(K5、N2); `rows` 之型別、各列之型別與列長比照 `phiBitset` 檢測; `packBits` 只收陣列與型別陣列; 訊息只帶位置 | 已套(2026-12-06 第951項④; 列之檢測 2026-12-29; `packBits` 之型別 2027-01-01) |
| R-KM-01 | 以距離函數 `funDist(i, j)` 之 k-medoids: `pamMedoids`(PAM 之 BUILD + SWAP〔FastPAM1 之求法〕,恰取 k 個中心、同分取序號小者、降幅 ≤ tol 即停)與 `claraMedoids`(CLARA,種子以 `makeRng` 之 32 位元輸出 ÷ 2^32)為本庫之自寫,不用內附之 `src/k-medoids` 與 npm `k-medoids`(理由逐條見本規則); 使用者之 `funDist` 之回傳值於全庫(含 `WCluster.cluster` 之兩種 k-medoids 後端)以 `checkDist` 同一判準與訊息檢測; `cluster` 之全部列對之距離總和須為有限數 | 已套(2026-12-07 擴充案; `cluster` 之檢測 2026-12-29; 總和 2026-12-30) |
| R-PHI-01 | `phiBitset` 之 phi 距離(1 − phi; 0/1 列之皮爾森相關)與 `jaccardBitset` 同類、共用 `popcount32` 與位元判定之規則(R-JB-01); 分母為 0 者 phi 記 0、結果夾於 [−1, 1] | 已套(2026-12-07 擴充案) |
| R-PCA-01 | PCA之分解一律用 `ml-pca`; 滿秩時即NIPALS之結果; 秩少於所求之成分數時多出之成分記0(門檻為相對平方和 `Number.EPSILON`),NIPALS中斷而秩未用盡者改用同套件之SVD; 僅1列得0; 變異溢位拒收 | 已套(2026-12-30,cl1910) |

## 已知限制(未做之項目,非死碼)

- **CL3(第951項④評估,第951項④續已改)**: `nCompNIPALS` 之讀取已由 `cint(rd(…, isnum))` 改為 `rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')`(見R-EM-03之再修訂; 測試 `test/unit-nComp.test.mjs`,變異 M77、M80、M99~M103). 改前現況(2026-12-06 實測,`cl951b` 報告): `0`、負數經 `ml-pca`/`ml-matrix` 以其原生訊息拒收,`1.5`、`2.9`、`0.5`、`'0x3'` 靜默取整或轉值為 2、3、1、3,`Infinity` 以回顯該數值之訊息拒收. **限制 ① 已於2026-12-15(cl1208,主控裁示4)解決**: 有效值超過資料之維度時 `WPCAMat` 仍拒收(上限取決於資料,維持拒收而非取預設,與 `kNumber` 之 K3 例外同向),但訊息由回顯使用者輸入 `N` 之 `nCompNIPALS[N] is more than the dimension[D] of data` 改為固定詞彙 `invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[D] of data`(只帶資料之維度 `D`,K9; 測試 `test/unit-nComp.test.mjs`、`test/unit-checkMat.test.mjs`). **仍存之限制**: ②`WClusterCore` 與 `WPCAMat` 各自以 `rd.int` 讀取同一鍵(`cluster` 先讀並轉為有效整數再交 `WPCAMat`,後者再讀一次): 結果層互為備援(`cluster` 之下界/描述由 `opt.debug` 警告之來源 tag `w-cluster cluster` 區分,PCA 入口由 `WCluster.PCA` 之 `0` 案區分,兩者各有只有它抓得到之案).
- **CL7(原R-EM-04範圍外; 2026-12-15 cl1208 已解決,主控裁示1)**: 純矩陣輸入(`mat`)與 `WCluster.PCA` 之資料元素原不檢測、不轉值(`usePCA: true` 時 `ml-pca` 之行為: 元素為字串即拋 `Input data contains non-numeric values`; `usePCA: false` 時 `k-means` 拋、`k-medoids` 以JavaScript隱式轉換、`e-means` 之 `flattenMat` 檢測轉換); 現已經單一入口 `checkMat` 檢測與轉值,見R-MAT-01.
- `WClusterLloyd.lloyd`(評測對照組,不由 `WCluster` 匯出)之opt仍以直接讀取取值(`opt.nIter` 等),不經 `getOptReader`: 輸出須逐位不變(R-EM-01、R-EM-06),且只供評測與測試之內部呼叫.
- `emeans` 之內部選項(`stats`、`initRows`、`initCentroids`)仍以 `opt && opt.x` 讀取(僅於 `parseOpt` 通過 = opt為一般物件或未給之後).
- e-means不含: spherical模式、`max_points_per_centroid`、量化、IVF近似指派、分散式/GPU、論文3.2節之慢速EMA收尾.
- 論文縮放律以 n/k>=8、高維嵌入資料擬合; 低維、小n、小k、重疊或無結構資料之表現見 `toolg/evalEmeans/REPORT.md`.
