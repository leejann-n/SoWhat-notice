// mammoth는 타입을 주지 않는다. 우리가 쓰는 부분만 적는다.
declare module "mammoth/mammoth.browser" {
  export function convertToHtml(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }>;
}
