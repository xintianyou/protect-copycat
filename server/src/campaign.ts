export const { campaign }: { campaign: string[] } = require('../../assets/resources/levels.json');
export function validWin(level: string, cleared: number) {
    const stage = campaign.indexOf(level);
    return stage >= 0 && cleared > stage && cleared <= campaign.length;
}
