import { matchNames } from './name-match';

const PEOPLE = [
  'Ahmad Odeh',
  'Sara Hamdan',
  'Khaled Nasser',
  'Rana Saleh',
  'Mohammad Ali',
];
const match = (asked: string) => matchNames(PEOPLE, (name) => name, asked);

describe('matchNames', () => {
  it.each([
    ['Ahmad', ['Ahmad Odeh']],
    ['ahmed', ['Ahmad Odeh']],
    ['\u0623\u062D\u0645\u062F', ['Ahmad Odeh']],
    ['\u0623\u062D\u0645\u062F \u0639\u0648\u062F\u0629', ['Ahmad Odeh']],
    ['\u0633\u0627\u0631\u0629', ['Sara Hamdan']],
    ['Sarah', ['Sara Hamdan']],
    ['\u062E\u0627\u0644\u062F', ['Khaled Nasser']],
    ['\u0631\u0646\u0627 \u0635\u0627\u0644\u062D', ['Rana Saleh']],
    ['Mohammed', ['Mohammad Ali']],
    ['\u0645\u062D\u0645\u062F', ['Mohammad Ali']],
    ['Ahmad, Sara', ['Ahmad Odeh', 'Sara Hamdan']],
  ])('finds %s', (asked, expected) => {
    expect(match(asked)).toEqual(expected);
  });

  it.each(['Omar', 'Ahmad Nasser', '', ' , ', 'a-e'])(
    'finds nobody for "%s"',
    (asked) => {
      expect(match(asked)).toEqual([]);
    },
  );
});
