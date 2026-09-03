export interface NoticeLedger {
  exists(id: string): Promise<boolean>;
  claim(id: string): Promise<boolean>;
}
