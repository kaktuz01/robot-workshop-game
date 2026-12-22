// Баланс и тексты игры. Чистые данные, без логики.

export const LINES = [
  { id: 'dust',   name: 'Пылик',     role: 'робот-уборщик',   color: '#19b5a5', v: 5,      t: 2.4, open: 0 },
  { id: 'sprout', name: 'Росток',    role: 'робот-садовник',  color: '#5bb544', v: 70,     t: 3.2, open: 900 },
  { id: 'brew',   name: 'Бариста',   role: 'варит кофе',      color: '#e8503a', v: 900,    t: 4,   open: 25e3 },
  { id: 'post',   name: 'Посыльный', role: 'робот-курьер',    color: '#ffb21a', v: 12e3,   t: 5,   open: 750e3 },
  { id: 'med',    name: 'Доктор Бип', role: 'робот-медик',    color: '#ff7aa2', v: 160e3,  t: 6,   open: 26e6 },
  { id: 'dj',     name: 'Диджей',    role: 'ведёт вечеринки', color: '#8a5cf0', v: 2.2e6,  t: 7,   open: 1.2e9 },
  { id: 'diver',  name: 'Водолаз',   role: 'изучает дно',     color: '#ff7a2f', v: 32e6,   t: 8,   open: 70e9 },
  { id: 'cosmo',  name: 'Космо',     role: 'робот-астронавт', color: '#3f7bff', v: 480e6,  t: 10,  open: 6e12 },
];

export const STATIONS = [
  { id: 'press', name: 'Пресс',    w: 0.8 },
  { id: 'arms',  name: 'Сборка',   w: 1.0 },
  { id: 'paint', name: 'Покраска', w: 0.9 },
];

export const MILESTONES = [10, 25, 50, 75, 100];   // дальше каждые 50 уровней

export const RESEARCH = [
  { id: 'sales',  name: 'Отдел продаж',     max: 50, cost: l => 2 + l,              text: l => `Роботы стоят на ${l * 10}% дороже`, step: '+10% к цене роботов' },
  { id: 'belt',   name: 'Быстрые станки',   max: 20, cost: l => 3 + 2 * l,          text: l => `Станции работают на ${l * 5}% быстрее`, step: '+5% к скорости станций' },
  { id: 'night',  name: 'Ночная смена',     max: 5,  cost: l => 4 + 4 * l,          text: l => `Без вас цех работает на ${50 + l * 10}% мощности`, step: '+10% к доходу, пока игра закрыта' },
  { id: 'store',  name: 'Большой склад',    max: 10, cost: l => 3 + 2 * l,          text: l => `Цех работает без вас до ${4 + l * 2} ч`, step: '+2 часа работы без вас' },
  { id: 'gold',   name: 'Золотая партия',   max: 10, cost: l => 5 + 4 * l,          text: l => l ? `${l}% роботов выходят золотыми и стоят ×10` : 'Золотых роботов пока нет', step: '+1% шанс золотого робота' },
  { id: 'bulk',   name: 'Оптовые закупки',  max: 10, cost: l => 4 + 3 * l,          text: l => `Улучшения дешевле на ${l * 3}%`, step: '−3% к цене улучшений' },
  { id: 'tap',    name: 'Крепкая хватка',   max: 10, cost: l => 2 + 2 * l,          text: l => `Нажатие ускоряет станок на ${6 + l * 2}%`, step: '+2% к силе нажатия' },
  { id: 'orders', name: 'Постоянные клиенты', max: 10, cost: l => 3 + 2 * l,        text: l => `За заказы платят на ${l * 20}% больше`, step: '+20% к оплате заказов' },
  { id: 'drone',  name: 'Диспетчерская',    max: 5,  cost: l => 4 + 3 * l,          text: l => `Дроны прилетают на ${l * 12}% чаще`, step: '+12% к частоте дронов' },
];

export const THEMES = [
  { name: 'Мастерская',   floor: '#23a99e', plate: '#dfe6e6', edge: '#ffb91f', sun: '#fff0d8', sunI: 2.5, sky: '#d8fff8', ground: '#2f8f8a', hemi: 0.5, env: 0.5 },
  { name: 'Закатный цех', floor: '#f0704f', plate: '#f3e2d8', edge: '#7a3cc9', sun: '#ffdcae', sunI: 2.6, sky: '#ffe3d6', ground: '#b84f55', hemi: 0.5,  env: 0.45 },
  { name: 'Ночная смена', floor: '#2a2a6b', plate: '#6f74c9', edge: '#4df0d0', sun: '#c9d2ff', sunI: 2.2, sky: '#8f9bff', ground: '#241f55', hemi: 0.7,  env: 0.38 },
  { name: 'Лунная база',  floor: '#8d86b3', plate: '#e4e1ef', edge: '#ff5d73', sun: '#ffffff', sunI: 2.6, sky: '#e9e6ff', ground: '#6c668f', hemi: 0.7,  env: 0.5 },
];

export const CLIENTS = [
  'Кафе «Угол»', 'Школа № 12', 'Отель «Бриз»', 'Библиотека', 'Ферма «Рассвет»', 'Городской парк', 'Театр кукол',
  'Музей техники', 'Аптека на площади', 'Порт «Северный»', 'Клуб «Орбита»', 'Детский сад «Гайка»', 'Обсерватория', 'Вокзал',
];

const lvl = s => s.lines.reduce((a, l) => Math.max(a, ...l.st, l.bp), 0);
export const GOALS = [
  { id: 'b1', name: 'Первая партия',        text: 'Собрать 25 роботов',               get: s => s.built, n: 25, chips: 2 },
  { id: 'a1', name: 'Первый работник',      text: 'Нанять оператора',                 get: s => s.hired, n: 1, chips: 2 },
  { id: 'l2', name: 'Расширение',           text: 'Построить 2 линии',                get: s => s.bestLine, n: 2, chips: 3 },
  { id: 'u1', name: 'Рационализатор',       text: 'Купить 50 улучшений',              get: s => s.ups, n: 50, chips: 3 },
  { id: 'o1', name: 'Точно в срок',         text: 'Сдать 3 заказа',                   get: s => s.ordersDone, n: 3, chips: 3 },
  { id: 'd1', name: 'Ловкие руки',          text: 'Поймать 5 дронов',                 get: s => s.drones, n: 5, chips: 4 },
  { id: 'l4', name: 'Настоящий завод',      text: 'Построить 4 линии',                get: s => s.bestLine, n: 4, chips: 6 },
  { id: 'v1', name: 'Полсотни',             text: 'Поднять что-нибудь до 50 уровня',  get: s => Math.max(s.bestLvl, lvl(s)), n: 50, chips: 6 },
  { id: 'r1', name: 'Мастер по ремонту',    text: 'Починить 10 поломок',              get: s => s.repairs, n: 10, chips: 6 },
  { id: 'b2', name: 'Тысяча друзей',        text: 'Собрать 1000 роботов',             get: s => s.built, n: 1000, chips: 6 },
  { id: 'o2', name: 'Надёжный поставщик',   text: 'Сдать 25 заказов',                 get: s => s.ordersDone, n: 25, chips: 10 },
  { id: 'l6', name: 'Громкое имя',          text: 'Построить 6 линий',                get: s => s.bestLine, n: 6, chips: 10 },
  { id: 'g1', name: 'Золотая лихорадка',    text: 'Собрать 25 золотых роботов',       get: s => s.golds, n: 25, chips: 10 },
  { id: 'f1', name: 'Переезд',              text: 'Открыть новую фабрику',            get: s => s.factories, n: 1, chips: 15 },
  { id: 'v2', name: 'Сотня',                text: 'Поднять что-нибудь до 100 уровня', get: s => Math.max(s.bestLvl, lvl(s)), n: 100, chips: 12 },
  { id: 'l8', name: 'К звёздам',            text: 'Построить все 8 линий',            get: s => s.bestLine, n: 8, chips: 20 },
  { id: 'b3', name: 'Миллион роботов',      text: 'Собрать 1 000 000 роботов',        get: s => s.built, n: 1e6, chips: 20 },
  { id: 'o3', name: 'Легенда города',       text: 'Сдать 100 заказов',                get: s => s.ordersDone, n: 100, chips: 25 },
  { id: 'f2', name: 'Сеть фабрик',          text: 'Открыть 5 новых фабрик',           get: s => s.factories, n: 5, chips: 40 },
];
