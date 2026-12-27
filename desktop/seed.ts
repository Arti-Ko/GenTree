import { v7 as id } from 'uuid'
import { type Family, type Person, type Link, type Sex, year } from '../src/model'

const men =
  'Павел Николай Фёдор Пётр Андрей Роман Лев Денис Егор Дмитрий Олег Виктор Илья Артём Кирилл Олег Владимир Георгий Михаил Сергей Иван Антон Константин Григорий Тимофей Максим'.split(
    ' ',
  )
const women =
  'Татьяна Ольга Ульяна Лидия Нина Екатерина Валерия Ева Марина Полина Вера Юлия София Диана Анна Елизавета Оксана Светлана Галина Людмила Лариса Алина Елена Олеся Виктория Зоя'.split(
    ' ',
  )
const jobs =
  'Учитель Архитектор Журналист Инженер Врач Музыкант Фотограф Геолог Переводчик Библиотекарь Художник Реставратор Агроном'.split(
    ' ',
  )
const places =
  'Тверь|Москва|Казань|Ярославль|Санкт-Петербург|Рязань|Самара|Вологда|Псков|Тула|Владимир|Кострома'.split(
    '|',
  )

export function seed(): Family {
  const f: Family = { people: [], links: [], trees: [], changes: [], tasks: [] }
  function start(name: string) {
    const t = { id: id(), name, center: '' }
    f.trees.push(t)
    return t
  }
  let tree = start('Ветровы')
  function add(
    name: string,
    sex: Sex,
    born: number | string,
    photo?: number,
    job?: string,
    place?: string,
  ): Person {
    const n = f.people.length
    const [first, middle = '', last = 'Ветров' + (sex === 'f' ? 'а' : '')] = name.split(' ')
    const y = year(String(born))
    const death = y && y < 1944 ? String(y + 64 + (n % 18)) : ''
    const p: Person = {
      id: id(),
      tree: tree.id,
      first,
      middle,
      last,
      sex,
      birth: String(born),
      until: '',
      life: death ? 'dead' : y ? 'alive' : 'unknown',
      death,
      place: place || places[(n * 7) % places.length],
      profession: job ?? (y > 2006 || !y ? '' : jobs[(n * 3) % jobs.length]),
      bio: '',
      source:
        y < 1944 ? 'Семейный архив, выписка из метрической книги' : 'Семейный архив, запись в альбоме',
      confidence: y < 1944 ? 85 : 98,
      photo,
    }
    f.people.push(p)
    if (!tree.center) tree.center = p.id
    return p
  }
  function marry(a: Person, b: Person) {
    const link: Link = { id: id(), type: 'marriage', a: a.id, b: b.id }
    f.links.push(link)
    return link
  }
  function child(union: Link, p: Person) {
    for (const a of [union.a, union.b])
      f.links.push({ id: id(), type: 'biological_parent', a, b: p.id, union: union.id })
    return p
  }
  const igor = add('Игорь Алексеевич', 'm', '1978-05-14', 0, 'Архитектор', 'Санкт-Петербург')
  igor.bio =
    'Проектирует загородные дома. В 2008 году начал собирать семейный архив Ветровых. Каждое лето вместе с детьми сплавляется по Волге.'
  const elena = add('Елена Андреевна', 'f', '1980-07-26', 1, 'Врач', 'Тверь')
  elena.bio = 'Работает детским врачом. Ведёт семейный фотоальбом и собирает рецепты бабушки Нины.'
  const couple = marry(igor, elena)
  const alex = add('Алексей Павлович', 'm', '1950-02-18', 2, 'Инженер', 'Тверь')
  const maria = add('Мария Петровна', 'f', '1953-09-02', 3, 'Учитель истории', 'Ярославль')
  alex.bio = 'Работал на вагоностроительном заводе. Вместе с братьями восстановил семейную дачу под Тверью.'
  maria.bio =
    'Более тридцати лет преподавала историю. Сохранила письма родителей и записи о семье Крыловых.'
  const parents = marry(alex, maria)
  child(couple, add('Михаил Игоревич', 'm', '2001-03-11', 4, 'Дизайнер', 'Санкт-Петербург'))
  child(couple, add('София Игоревна', 'f', '2005-11-21', 5, 'Студентка', 'Санкт-Петербург'))
  child(couple, add('Артём Игоревич', 'm', '2010-06-05', 6, '', 'Санкт-Петербург'))
  child(couple, add('Алиса Игоревна', 'f', '2014-01-17', 7, '', 'Санкт-Петербург'))
  child(parents, igor)
  const sister = child(parents, add('Ольга Алексеевна', 'f', '1983-12-15', 8))
  const brother = child(parents, add('Сергей Алексеевич', 'm', '1974-04-19', 10))
  const gp = add('Павел Иванович', 'm', 1921, 12)
  const gm = add('Вера Николаевна', 'f', 1925, 13)
  const pg = marry(gp, gm)
  child(pg, alex)
  const mg = marry(
    add('Пётр Семёнович Крылов', 'm', 1923, 14),
    add('Нина Ильинична Крылова', 'f', 1928, 15),
  )
  child(mg, maria)
  const sideL = marry(brother, add('Ирина Игоревна', 'f', 1976, 11))
  const sideR = marry(add('Андрей Максимович Соколов', 'm', 1981, 9), sister)
  const nephew = child(sideL, add('Александр Сергеевич', 'm', 1999, 30))
  const young = marry(nephew, add('Таисия Романовна', 'f', 2000))
  child(young, add('Лев Александрович', 'm', '2024-04-05'))
  child(sideL, add('Анна Сергеевна', 'f', 2003, 31))
  child(sideR, add('Кирилл Андреевич Соколов', 'm', 2017, 28))
  child(sideR, add('Дарья Андреевна Соколова', 'f', 2020, 29))
  const great = marry(add('Иван Фёдорович', 'm', 1892, 16), add('Любовь Васильевна', 'f', 1895, 17))
  child(great, gp)
  const root = marry(add('Фёдор Степанович', 'm', 1861, 18), add('Ксения Матвеевна', 'f', 1865, 19))
  child(
    root,
    f.people.find((p) => p.id === great.a)!,
  )
  const branchNames = [
    'Белов',
    'Морозов',
    'Лебедев',
    'Кузнецов',
    'Лавров',
    'Ковалёв',
    'Смирнов',
    'Романов',
    'Зайцев',
    'Осипов',
    'Фомин',
    'Волков',
    'Громов',
    'Васильев',
    'Дроздов',
    'Орлов',
    'Мельников',
    'Павлов',
  ]
  let k = 0
  function grow(parent: Link, y: number, surname: string, depth: number) {
    for (let j = 0; j < 2; j++) {
      const i = k++,
        male = j === 0
      const yr = y + j * 5
      const p = child(
        parent,
        add(
          (male ? men[i % men.length] : women[(i * 3) % women.length]) + '  ' + surname + (male ? '' : 'а'),
          male ? 'm' : 'f',
          yr,
        ),
      )
      if (!depth) continue
      const next = male ? surname : branchNames[(i * 5) % branchNames.length]
      const spouse = add(
        (male ? women[(i + 7) % women.length] : men[(i + 10) % men.length]) +
          '  ' +
          next +
          (male ? 'а' : ''),
        male ? 'f' : 'm',
        yr + (male ? 2 : -3),
      )
      const pair = male ? marry(p, spouse) : marry(spouse, p)
      grow(pair, yr + 25, next, depth - 1)
    }
  }
  const elder = child(root, add('Николай Фёдорович', 'm', 1887, 20))
  grow(marry(elder, add('Клара Петровна', 'f', 1890, 21)), 1914, 'Ветров', 3)
  const younger = child(root, add('Александр Фёдорович', 'm', 1898, 22))
  grow(marry(younger, add('Екатерина Львовна', 'f', 1900, 23)), 1922, 'Ветров', 3)
  const uncle = child(pg, add('Вадим Павлович', 'm', 1956, 24))
  grow(marry(uncle, add('Зинаида Олеговна', 'f', 1959, 25)), 1983, 'Ветров', 1)
  const cousin = child(mg, add('Юрий Петрович Крылов', 'm', 1959))
  const firstMarriage = marry(cousin, add('Валерия Ефимовна Крылова', 'f', 1961))
  child(firstMarriage, add('Павел Юрьевич Крылов', 'm', 1986, 26))
  const secondMarriage = marry(cousin, add('Лилия Михайловна Крылова', 'f', 1966))
  child(secondMarriage, add('Евгения Юрьевна Крылова', 'f', 1991, 27))
  const uncertain = f.people.find((p) => p.photo === 23)!
  uncertain.until = '1904'
  uncertain.confidence = 55
  uncertain.source = 'Две версии в семейном архиве'
  const unknown = f.people.find((p) => p.photo === 21)!
  unknown.birth = ''
  unknown.confidence = 60
  for (const [name, surname] of [
    ['Орловы', 'Орлов'],
    ['Мельниковы', 'Мельников'],
  ]) {
    tree = start(name)
    const pair = marry(
      add('Борис Иванович ' + surname, 'm', 1937),
      add('Людмила Александровна ' + surname + 'а', 'f', 1941),
    )
    grow(pair, 1964, surname, 1)
  }
  tree = start('Зимовы')
  const solo = add('Валентина Олеговна Зимова', 'f', 1965)
  solo.life = 'unknown'
  syncTasks(f)
  f.changes.push({
    id: id(),
    text: 'Создан демонстрационный архив · ' + f.people.length + ' чел.',
    who: igor.id,
    at: new Date().toISOString(),
    command: id(),
  })
  return f
}

export function syncTasks(f: Family) {
  const previous = f.tasks
  f.tasks = []
  const connected = new Set(f.links.flatMap((l) => [l.a, l.b]))
  for (const p of f.people) {
    const task = (title: string) =>
      f.tasks.push(
        previous.find((t) => t.who === p.id && t.title === title) ?? { id: id(), who: p.id, title },
      )
    if (!p.birth) task('Уточнить дату рождения')
    if (p.until) task('Сверить версии даты рождения')
    if (!connected.has(p.id)) task('Добавить родственную связь')
    if (p.life === 'unknown') task('Уточнить статус жизни')
    if (p.life === 'dead' && !p.death) task('Уточнить дату смерти')
  }
}
