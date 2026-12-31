const parts = [
    ['梁山', '水泊', '景阳冈', '东溪村', '浔阳江', '清风寨', '祝家庄', '野猪林'],
    '踏逐追凌破飞镇行',
    '风云月浪雪雷山江',
    '客郎侠虎龙鹰豹蛟',
];
export const nicknameCount = parts.reduce((size, part) => size * part.length, 90);
export function nicknameAt(index: number) {
    let name = String(10 + (index % 90));
    index = Math.floor(index / 90);
    for (let i = parts.length - 1; i >= 0; i--) {
        const part = parts[i];
        name = part[index % part.length] + name;
        index = Math.floor(index / part.length);
    }
    return name;
}
