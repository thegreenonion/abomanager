import type {ContractInput} from './contract-input.ts';
export type ImportField=Exclude<keyof ContractInput,'reminder_days'>;
export type FieldSource={page:number;text:string};
export type FieldCandidate={value:string|number|null;sources:FieldSource[];note?:string};
export type ImportedField={status:'recognized'|'suggested'|'missing'|'ambiguous';candidates:FieldCandidate[];note?:string};
export type ContractExtraction={document_kind:'contract'|'invoice'|'unknown';page_count:number;draft:Partial<ContractInput>;fields:Partial<Record<ImportField,ImportedField>>;warnings:string[];term_months?:number[]};
export type TextPage={page:number;lines:string[]};
export const PDF_IMPORT_LIMITS={bytes:10*1024*1024,pages:50,timeout:30000,textCharacters:500000} as const;
