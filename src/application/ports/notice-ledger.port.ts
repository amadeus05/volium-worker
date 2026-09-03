export interface NoticeLedger {
  claim(id: string): Promise<boolean>;
}
