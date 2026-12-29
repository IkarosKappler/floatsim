/**
 * Wraps a Record<string,string> and adds type conversion methpds.
 *
 * @author   Ikars Kappler
 * @version  1.0.0
 * @date     2023-03-13
 * @modified 2023-03-13 Tweaked the getBoolean() method to accept "true" and "false".
 */
export declare class Params {
    baseParams: Record<string, string>;
    constructor(baseParams: Record<string, string>);
    getString(name: string, fallback: string): string;
    getNumber(name: string, fallback: number): number;
    getBoolean(name: string, fallback: boolean): boolean;
}
