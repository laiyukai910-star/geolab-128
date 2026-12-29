const messages = new Map(`
公共领域设施|Объекты CC0|CC0 施設
Legend|Легенда|凡例
Uniform|Везде|一様
No valid land values|Нет данных по суше|有効な陸域データなし
Histogram sample|Выборка|標本数
No channel|Вне русла|河道外
Logarithmic scale|Логарифмическая шкала|対数目盛
Global custom|Свои условия|任意の地域
Global|Мир|全世界
keep current environmental conditions and fauna|сохранить условия и фауну|現在の環境と動物相を維持
Landform: Custom terrain|Рельеф: свой|地形：カスタム
Reference: user-defined parameters|параметры пользователя|ユーザー設定
No scenic reproduction|Без образца|指定なし
生态模型库|Экологические модели|生態モデル
搜索模型或生态群落|Поиск моделей и биотопов|モデル・生息環境を検索
未解析|Не определено|未分類
表土/根区|Почва и корни|表土・根域
风化壳|Кора выветривания|風化層
冲洪积含水层|Аллювиальный горизонт|沖積帯水層
裂隙基岩|Трещиноватая порода|亀裂性基盤岩
完整基岩|Монолитная порода|健全基盤岩
黏土隔水层|Глинистый водоупор|粘土遮水層
可溶碳酸盐岩|Растворимые карбонаты|可溶性炭酸塩岩
自然地表（示意）|Природная поверхность|自然地表（模式図）
高程|Высота|標高
生态连通度|Связность местообитаний|生息地の連結性
动物丰富度|Число видов животных|動物の種数
气候|Климат|気候
降水|Осадки|降水量
温度|Температура|気温
汇流|Водосборная площадь|集水面積
流速|Скорость течения|流速
剪切应力|Касательное напряжение|せん断応力
输沙能力|Транспорт наносов|土砂輸送能力
侵蚀风险|Риск эрозии|侵食リスク
淤积风险|Риск заиления|堆積リスク
综合灾害|Суммарная опасность|複合災害
洪水风险|Риск паводка|洪水リスク
干旱胁迫|Стресс от засухи|乾燥ストレス
野火风险|Риск природных пожаров|山火事リスク
滑坡风险|Риск оползней|地すべりリスク
建筑灾害损伤|Повреждение зданий|建物被害
时间植被变化|Изменение растительности|植生の経時変化
地下岩性|Литология|地下の岩相
地下含水层|Водоносный горизонт|帯水層
地应力/液化|Напряжение и разжижение|地圧・液状化
地下可信度|Достоверность разреза|地下推定の信頼度
地下工程风险|Риск подземных работ|地下工事リスク
数据可信度|Надёжность данных|データ信頼度
坡度|Крутизна склона|傾斜角
曲率|Кривизна|曲率
地形位置指数 (TPI)|Положение в рельефе (TPI)|地形位置指数 (TPI)
地表粗糙度|Неровность поверхности|地表の起伏
植被覆盖|Растительный покров|植被率
植被功能型|Тип растительности|植生機能型
植被碳储量|Углерод в растительности|植生炭素蓄積量
冠层高度|Высота полога|樹冠高
叶面积指数|Индекс листовой поверхности|葉面積指数
土地覆盖|Земной покров|土地被覆
土壤|Почва|土壌
入渗能力|Способность к инфильтрации|浸透能
土壤水|Почвенная влага|土壌水分
根系深度|Глубина корней|根系深度
不透水面|Водонепроницаемая поверхность|不浸透面
径流系数|Коэффициент стока|流出係数
湿润指数|Индекс влажности|湿潤指数
局地风场|Поле ветра|局地風
实际蒸散|Фактическое испарение|実蒸発散量
水量平衡|Водный баланс|水収支
坡向|Экспозиция склона|斜面方位
分层晕渲|Гипсометрическая карта с отмывкой|段彩陰影図
多向地形阴影|Многосторонняя отмывка|多方向陰影起伏図
河道流量|Расход воды|河川流量
河流级别|Порядок водотока|河川次数
水流功率|Мощность потока|流水の仕事率
事件径流系数|Коэффициент ливневого стока|降雨イベント流出係数
径流曲线数|Кривое число стока (CN)|流出曲線番号 (CN)
地下水补给|Питание подземных вод|地下水涵養量
土壤蓄水变化|Изменение запаса влаги|土壌貯水量の変化
饱和导水率|Коэффициент фильтрации|飽和透水係数
冠层粗糙度长度|Шероховатость полога|樹冠の粗度長
根系黏聚力|Сцепление корней|根系粘着力
风遮蔽|Защищённость от ветра|遮風効果
雨影效应|Дождевая тень|雨陰効果
危险性（物理量）|Опасности: физические величины|災害の物理量
危险性（当前时刻）|Опасности на текущий момент|現在の災害リスク
水文与水力|Гидрология и гидравлика|水文・水理
流向|Направление стока|流向
地下|Недра|地下
地表属性|Свойства поверхности|地表特性
洪水淹没深度|Глубина затопления|浸水深
洪水流速|Скорость паводкового потока|洪水流速
边坡安全系数|Коэффициент устойчивости склона|斜面安全率
水分盈亏|Баланс влаги|水分過不足
细小可燃物含水率|Влажность мелкого горючего материала|細粒可燃物の含水率
当前时刻洪水风险|Текущий риск паводка|現在の洪水リスク
当前时刻干旱胁迫|Текущий стресс от засухи|現在の乾燥ストレス
当前时刻野火风险|Текущий риск пожаров|現在の山火事リスク
当前时刻滑坡风险|Текущий риск оползней|現在の地すべりリスク
当前时刻综合危险度|Текущая суммарная опасность|現在の総合危険度
当前植被覆盖估算|Оценка растительного покрова|現在の推定植被率
期末植被覆盖预测|Прогноз покрова на конец периода|期末の予測植被率
河道水深|Глубина русла|河道水深
河道宽度|Ширина русла|河道幅
床面剪切应力|Касательное напряжение на дне|河床せん断応力
输沙强度指标|Индекс переноса наносов|土砂輸送強度指数
年径流深|Годовой слой стока|年間流出高
年径流总量|Годовой объём стока|年間流出量
填洼后高程|Высота после заполнения впадин|窪地補填後の標高
D∞ 流向方位角|Азимут стока D∞|D∞ 流向方位角
主流向分配比例|Доля основного стока|主流向への配分率
次流向分配比例|Доля вторичного стока|副流向への配分率
基岩埋深|Глубина коренных пород|基盤岩深度
地下水位埋深|Глубина грунтовых вод|地下水面深度
地下储水量|Запас подземных вод|地下貯水量
岩体破裂风险|Риск разрушения пород|岩盤破壊リスク
液化风险|Риск разжижения|液状化リスク
地下推断可信度|Надёжность оценки недр|地下構造推定の信頼度
冠层截留容量|Удержание воды пологом|樹冠遮断容量
植被恢复力|Восстановление растительности|植生回復力
风暴露度|Открытость ветру|風への露出度
Find a tool or setting|Найти инструмент|ツールや設定を検索
Search settings, layers, presets and exports|Поиск настроек, слоёв и экспорта|設定・レイヤー・プリセットを検索
Facilities|Объекты|施設
Wildlife|Фауна|野生生物
Satellite map|Снимки|衛星地図
Run|Запуск|実行
Surface|Поверхность|地表
Section|Разрез|断面
Underwater|Под водой|水中
Cave|Пещера|洞窟
Imagery|Снимки|画像
Distribution & threshold|Распределение и порог|分布としきい値
Values ASC|Данные ASC|数値 ASC
Mask ASC|Маска ASC|マスク ASC
Model ready|Модель готова|計算完了
All metrics|Все показатели|全指標
Terrain|Рельеф|地形
Peak|Макс. высота|最高点
Low|Мин. высота|最低点
Slope|Уклон|平均傾斜
Land|Суша|陸域
Layers|Слои|レイヤー
Mean|Среднее|平均
Roughness|Неровность|粗度
Fracture|Трещины|亀裂
Engineering|Строительство|工学リスク
Support|Надёжность|信頼度
Boreholes|Скважины|ボーリング
Climate|Климат|気候
Temperature|Температура|気温
Rainfall|Осадки|降水量
Wind|Ветер|風速
Actual ET|Испарение|実蒸発散量
Day|День|日
Snow|Снег|積雪
Hydrology|Гидрология|水文
Main stem|Главное русло|本流
Routing|Схема стока|流下方式
Velocity|Скорость|流速
Max width|Макс. ширина|最大幅
Water table|Глубина вод|地下水深
Runoff|Сток|流出
Infiltration|Инфильтрация|浸透
Aquifer|Водоносность|帯水性
Residual|Невязка|残差
Ecology|Экология|生態
Carbon|Углерод|炭素
Blocks|Блоки|区画
Connectivity|Связность|連結性
Integrity|Целостность|健全性
Resilience|Устойчивость|回復力
Closure|Баланс|収支
Life & hazards|Виды и риски|生物・災害
Species|Виды|種数
Population|Численность|個体数
Corridors|Коридоры|移動経路
Risk|Риск|リスク
Erosion|Эрозия|侵食
Events|События|イベント
Flood|Паводок|洪水
Drought|Засуха|干ばつ
Fire|Пожар|火災
Landslide|Оползень|地すべり
Diagnostics|Проверка|検証
Obs. support|Наблюдения|観測
Checks|Проверки|物理検査
Coupling|Связи|連成
Year|Год|年
Graphics|Графика|描画
Hardware|Оборудование|ハードウェア
Source|Источник|データソース
Model outlet|Выход бассейна|流域出口
Data|Данные|データ
Weather|Погода|気象
Time & hazards|Риски|時間・災害
Export|Экспорт|出力
Seed|Зерно генератора|乱数シード
Sandbox extent|Размер области|対象範囲
Continental and regional environmental template|Природный регион|大陸・地域テンプレート
Landform preset|Тип рельефа|地形プリセット
Scenic reference|Природный объект|景勝地
Locate site · Get real terrain|Загрузить рельеф местности|実地形を取得
Grid|Сетка|格子
GPU detail quality|Детализация|描画品質
Relief|Перепад высот|起伏量
Ridge weight|Выраженность хребтов|尾根の強さ
Tectonic uplift|Поднятие|地殻隆起
Sea level|Уровень моря|海水準
Sub-grid detail|Микрорельеф|微地形
Terrain complexity|Сложность рельефа|地形の複雑さ
Landform diversity|Разнообразие рельефа|地形の多様性
Ecological block grid|Экологическая сетка|生態区画
Observed data weight|Вес наблюдений|観測の重み
Apply continental template|Применить регион|地域設定を適用
Generate landform|Создать рельеф|地形を生成
Rebuild terrain|Перестроить рельеф|地形を再構築
Apply erosion|Рассчитать эрозию|侵食を計算
Location|Место|地点
Files|Файлы|ファイル
Load|Загрузить|読み込み
Observed data|Наблюдения|観測データ
Center latitude|Широта центра|中心緯度
Center longitude|Долгота центра|中心経度
Extent (km)|Размер (км)|範囲 (km)
Start year|Начальный год|開始年
End year|Конечный год|終了年
USGS gage ID|Код поста USGS|USGS 観測所 ID
Data proxy URL|Адрес прокси|プロキシ URL
Fetch relief|Получить ЦМР|標高を取得
Apply terrain|Применить рельеф|地形を適用
Save DEM|Сохранить ЦМР|DEM を保存
Build acquisition plan|План сбора данных|取得計画を作成
Export acquisition plan|Сохранить план|取得計画を出力
Check online sources|Проверить источники|データ元を確認
Export source manifest|Список источников|出典一覧を出力
Find DEM products|Найти ЦМР|DEM を検索
Load Daymet weather|Загрузить Daymet|Daymet 気象データ
Load OSM infrastructure|Загрузить объекты OSM|OSM 施設を取得
Find USGS gages|Найти посты USGS|USGS 観測所を検索
Choose files|Выбрать файлы|ファイルを選択
Calibration strength|Степень калибровки|較正強度
Fetch USGS calibration|Калибровка USGS|USGS 較正値
Apply discharge-scale advice|Поправка расхода|流量補正を適用
Apply split-scale advice|Раздельная поправка|分割補正を適用
Manual surface / climate scenario|Поверхность и климат|地表・気候シナリオ
Scenario type|Тип сценария|シナリオ種別
Geometry|Геометрия|形状
Coordinates|Координаты|座標
Radius (km)|Радиус (км)|半径 (km)
Vegetation change|Изменение покрова|植生変化
Canopy height (m)|Высота полога (м)|樹冠高 (m)
Root depth (m)|Глубина корней (м)|根系深度 (m)
Impervious fraction|Доля покрытий|不浸透面率
Wind direction|Направление ветра|風向
Add surface scenario|Добавить сценарий|地表シナリオを追加
Clear surface scenarios|Очистить сценарии|シナリオを消去
Manual infrastructure|Размещение объектов|施設の配置
Type|Тип|種類
气象预设|Тип погоды|気象プリセット
选择预设|Выбрать|選択
静风|Штиль|無風
暖湿海风|Тёплый морской ветер|暖湿な海風
干热内陆风|Жаркий сухой ветер|高温乾燥風
寒冷北风|Холодный северный ветер|寒冷な北風
恢复默认气象|Сбросить погоду|気象を初期化
来风方向 (°)|Откуда дует ветер (°)|風向 (°)
基准风速 (m/s)|Скорость ветра (м/с)|基準風速 (m/s)
海平面基准气温 (°C)|Температура у моря (°C)|海面気温 (°C)
湿润系数|Коэффициент увлажнения|湿潤係数
区域降水倍率|Множитель осадков|降水倍率
植被覆盖倍率|Множитель покрова|植被倍率
纬度|Широта|緯度
气温递减率 (°C/km)|Градиент (°C/км)|気温減率 (°C/km)
雨影回溯距离 (km)|Длина дождевой тени (км)|雨陰の参照距離 (km)
渗透率|Проницаемость|透水性
地下层数|Число слоёв|地下層数
地下深度|Глубина модели|地下深度
地质复杂度|Сложность геологии|地質の複雑さ
含水补给|Подпитка|地下水涵養
Vertical exaggeration|Масштаб высоты|高さ倍率
Vegetation feedback|Влияние покрова|植生応答
Run simulation|Пересчитать|再計算
Reset view|Сбросить вид|視点を戻す
Overview rivers|Показать реки|河川を表示
Focus main river|К главной реке|本流に移動
Highlight rising head in overview|Выделить рост напора|水頭上昇を強調
Storm depth (mm) · blank for auto|Ливень (мм), пусто: авто|雨量 (mm)・空欄で自動
Event runoff ratio|Коэффициент стока|イベント流出係数
Export water ledger JSON|Водный баланс JSON|水収支 JSON
Evolve river bed|Изменение русла|河床変動を計算
Export bed CSV|Русло CSV|河床 CSV
Time and hazards|Время и риски|時間と災害
Simulation years|Период (лет)|計算年数
Current year|Текущий год|現在年
Day of year|День года|年内通算日
Hazard mode|Тип опасности|災害モード
Play|Пуск|再生
Pause|Пауза|一時停止
View|Вид|表示
Probe|Зонд|調査
Brush|Кисть|ブラシ
Analysis layers|Слои анализа|解析レイヤー
Volume view|Вид объёма|立体表示
Section position %|Положение среза %|断面位置 %
Underground exaggeration|Масштаб глубины|地下倍率
Sky environment|Небо|空
Cave length m|Длина пещеры (м)|洞窟長 (m)
Chamber radius m|Радиус полости (м)|空洞半径 (m)
Chamber center depth m|Глубина полости (м)|空洞中心深度 (m)
Sea and rivers|Море и реки|海と河川
Light attenuation Kd (1/m)|Ослабление света Kd|光減衰係数 Kd
Sea salinity (PSU)|Солёность (PSU)|海水塩分 (PSU)
Rock, scree and snow|Скалы, осыпи и снег|岩・崖錐・積雪
Geological diagnostic overlay|Геологический слой|地質診断
Wind vectors|Векторы ветра|風ベクトル
Spatial grid|Пространственная сетка|空間格子
Scanned reference model|Скан объекта|スキャンモデル
Return to terrain|К рельефу|地形へ戻る
Model catalogue|Каталог моделей|モデル一覧
Detail tier|Детализация|詳細度
View model|Открыть модель|モデルを表示
Surface and subsurface probe|Зондирование|地表・地下調査
Depth below ground (m)|Глубина (м)|地表下深度 (m)
Export column|Экспорт колонки|柱状図を出力
Wildlife ecology|Экология фауны|野生生物の生態
Wildlife abundance|Численность животных|個体数
Migration coupling|Связь миграций|移動の連動
Habitat sensitivity|Чувствительность среды|生息地感度
Visible wildlife limit|Лимит особей|表示上限
3D wildlife layer|Животные в 3D|生物の立体表示
Wildlife display scale|Масштаб животных|生物表示倍率
Batch wildlife release|Выпуск групп|生物の一括放出
Individuals per batch|Размер группы|一回の個体数
Target habitat|Среда обитания|対象生息地
Specific block ID|Номер блока|区画 ID
Add release batch|Добавить группу|グループ追加
Execute all batches|Выпустить все|すべて放出
Clear batches|Очистить|消去
Filter species|Фильтр видов|種を検索
Organism morphotypes|Морфотипы|形態型
Inspect specimen|Изучить образец|標本を観察
3D ecosystem layer|Экосистема в 3D|生態系の立体表示
3D block layer|Блоки в 3D|区画の立体表示
Radius|Радиус|半径
Scenario|Сценарий|シナリオ
Settings|Настройки|設定
Scenario synthesis|Сводка сценария|シナリオ概要
Scenario name|Название сценария|シナリオ名
Exploration purpose|Цель исследования|研究目的
Scenario notes|Примечания|メモ
Active coupling pathways|Активные связи|連成経路
Priority follow-up actions|Приоритеты|優先事項
Physical coupling & engine interoperability|Физика и обмен данными|物理連成・外部連携
Checks and invalid records|Проверки и ошибки|検査と不正な記録
Rust computation core|Ядро Rust|Rust 計算コア
Run backend verification|Проверить ядро|バックエンド検証
Export backend report|Отчёт ядра|検証レポート
Unity scene package|Сцена Unity|Unity シーン
Unreal scene package|Сцена Unreal|Unreal シーン
Quality report|Отчёт о качестве|品質レポート
Vegetation visible|Растительность|植生表示
Data template|Шаблон данных|データ雛形
Uncertainty ensemble|Ансамбль сценариев|不確実性解析
Longitude|Долгота|経度
Fit selection|К выделению|選択範囲に合わせる
Drape imagery|Наложить снимок|画像を重ねる
Import region|Импорт области|地域を取り込む
汇流模式|Схема стока|流下方式
D∞ 连续流向|D∞ непрерывное|D∞ 連続流向
D8 单流向|D8 одно направление|D8 単一流向
MFD 多流向|MFD несколько направлений|MFD 多方向
成河阈值|Порог зарождения рек|河道形成しきい値
河道流量倍率|Множитель расхода|流量倍率
侵蚀强度|Интенсивность эрозии|侵食強度
高精|Высокое|高精細
研究级细节|Исследовательское|研究用
电影级全量细节|Кинематографическое|映像用
特写级细节|Крупный план|接写用
全球自定义 · 保留当前自然条件|Свои параметры|現在の自然条件を維持
自定义地形|Свой рельеф|カスタム地形
Hydrology & subsurface|Гидрология и недра|水文・地下
Terrain & geology|Рельеф и геология|地形・地質
Layers & editing|Слои и правка|レイヤー・編集
Weather & climate|Погода и климат|気象・気候
Data & facilities|Данные и объекты|データ・施設
Daily flow evaluation|Проверка суточного расхода|日流量の検証
Imported gauge|Данные поста|観測所データ
Holdout start|Начало проверки|検証開始日
Warm-up days|Разогрев (дни)|助走日数
Daily CSV|По дням CSV|日別 CSV
Report JSON|Отчёт JSON|報告 JSON
Observed|Наблюдения|観測
Lumped model|Модель бассейна|集中型モデル
Holdout|Проверка|検証期間
Reference|Базовый период|基準期間
Period|Период|期間
Pairs|Дни|対応日
Coverage|Охват|網羅率
Bias|Смещение|偏差
SD ratio|Отн. СКО|標準偏差比
Reference-mean RMSE|RMSE базового среднего|基準平均の RMSE
MSE skill|Снижение MSE|MSE 改善率
Forcing gaps|Пропуски погоды|気象欠測
Warm-up|Разогрев|助走
Max daily residual|Макс. невязка|最大日残差
Dated gauge discharge required.|Нужны суточные расходы с датами.|日付付きの実測流量が必要です。
Gauge drainage area (km²) required.|Нужна площадь водосбора (км²).|集水面積 (km²) が必要です。
Daily precipitation and temperature required.|Нужны суточные осадки и температура.|日降水量と気温が必要です。
Legend|Легенда|凡例
Adaptive|По данным|自動調整
Linear|Линейная|線形
Log|Логарифм.|対数
Clipped|Обрезка|範囲外あり
Uniform|Постоянное|均一
No valid land values|Нет данных на суше|陸域の有効値なし
Reference range|Базовый диапазон|基準範囲
Full range|Весь диапазон|全範囲
Locked scale|Фиксировать шкалу|範囲を固定
Colour range|Цветовая шкала|色の範囲
Water|Вода|水域
No data|Нет данных|欠測
No channel|Вне русла|河道なし
Min|Мин.|最小
Max|Макс.|最大
Area mean|Среднее|面積平均
Area|Площадь|面積
Nodes|Узлы|格子点
Area threshold|Порог площади|面積のしきい値
of valid area|от площади|有効域の割合
Map layer|Слой карты|地図レイヤー
Application language|Язык|表示言語
Close|Закрыть|閉じる
Zoom in|Приблизить|拡大
Zoom out|Отдалить|縮小
Toggle overview|Свернуть или развернуть сводку|指標を開閉
Export statistics JSON|Скачать статистику JSON|統計 JSON を出力
未分类|Без класса|未分類
无植被|Нет растительности|植生なし
阔叶林|Лиственные леса|広葉樹林
针叶林|Хвойные леса|針葉樹林
混交林|Смешанные леса|混交林
灌丛|Кустарники|低木林
草地|Луга|草地
农田|Поля|農地
湿地植被|Болотная растительность|湿地植生
城市绿地|Городские насаждения|都市緑地
稀疏植被/裸地|Редкая растительность|疎な植生・裸地
开放水体|Открытая вода|開放水面
低强度建设|Редкая застройка|低密度市街地
建设用地|Застройка|市街地
裸地|Голый грунт|裸地
落叶林|Листопадный лес|落葉樹林
常绿林|Вечнозелёный лес|常緑樹林
牧草/农草|Пастбища|牧草地
耕地|Пашня|耕地
木本湿地|Заболоченный лес|樹林湿地
草本湿地|Травяное болото|草本湿地
未知|Неизвестно|不明
高入渗|Высокая|高浸透
中高入渗|Умеренно высокая|やや高い浸透
中低入渗|Умеренно низкая|やや低い浸透
低入渗|Низкая|低浸透
无河道|Вне русла|河道なし
级|Порядок|次数
地表|Поверхность|地表
地下剖面|Подземный разрез|地下断面
水下|Под водой|水中
洞穴|Пещера|洞窟
River network|Речная сеть|河川網
Subsurface voxel|Воксели недр|地下ボクセル
Subsurface cube ledger|Баланс недр|地下収支
Subsurface column inference|Колонки недр|地層推定
Subsurface transect|Разрез недр|地下断面
Local refinement|Локальная детализация|局所細分化
Watershed delineation|Водосбор|流域抽出
Watershed grid|Сетка водосбора|流域格子
Research audit|Аудит модели|研究監査
Spatial alignment|Привязка|位置合わせ
Landform process|Рельефообразование|地形形成
Research gate|Проверки модели|モデル検査
Infrastructure impact|Влияние объектов|施設影響
Infrastructure block|Блоки объектов|施設区画
Infrastructure cell|Ячейки объектов|施設格子
Infrastructure suitability|Пригодность участка|立地適性
Building resilience|Устойчивость зданий|建物耐性
Building recovery|Восстановление зданий|建物復旧
Parameters|Параметры|パラメータ
Hazard event|Опасные события|災害イベント
Time-series|Временной ряд|時系列
Physical time|Время модели|計算時間
Gate ledger|Журнал проверок|検査記録
Physical coupling|Физические связи|物理連成
Species diagnostics|Анализ видов|種の診断
Ecological integrity|Целостность экосистемы|生態系健全性
`.trim().split("\n").map(line => {
  const [key, ru, ja] = line.split("|");
  return [key.toLowerCase(), { ru, ja }];
}));

export const supportedLocale = code => ["en", "zh-CN", "ru", "ja"].includes(code) ? code : "en";
export const hasPhrase = (source,lang) => (lang==="ru" || lang==="ja") && messages.has(source?.trim().toLowerCase());

export function phrase(source, lang = globalThis.__geoLabLocale?.locale) {
  if ((lang !== "ja" && lang !== "ru") || !source) return source;
  const key = source.trim().toLowerCase();
  const value = messages.get(key)?.[lang];
  if (value) return source.replace(source.trim(), value);
  if (/² Grid · cell /i.test(source)) return source.replace(/² Grid · cell /i, lang==="ja"?"² 格子 · セル ":"² сетка · ячейка ");
  if (source.includes(" · ")) return source.split(" · ").map(part => phrase(part, lang)).join(" · ");
  return source.replace(/^(.+?) (GeoJSON|JSON|CSV|Markdown)$/, (_, name, ext) =>
    (messages.get(name.toLowerCase())?.[lang] || name) + " " + ext);
}
