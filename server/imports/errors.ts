export class ImportError extends Error {
 status:number;code:string;
 constructor(code:string,message:string,status=422){super(message);this.name='ImportError';this.code=code;this.status=status;}
}
