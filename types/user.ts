// ===================== types/user.ts =====================
export interface IPersonal {
  _id: string;
  name: string;
  fName: string;
  sName: string;
  province: string;
  /** Hudud: shahar yoki tuman */
  district?: string;
  createdAt: string;
  updatedAt: string;
  __v: number;
}

export interface IJob {
  _id: string;
  position: string;
  organ: string;
  department: string;
  militaryRank: string;
  role: string;
  roleName?: string;
  isUserTrue: boolean;
  /** Admin ro'yxatida: userning huquqlari va shahobchasi */
  permissions?: string[];
  shahobcha?: string;
  /** SuperAdmin ro'yxatida: shahobcha identifikatori va nomi */
  shahobchaId?: string | null;
  shahobchaName?: string;
  createdAt: string;
  updatedAt: string;
  __v: number;
}

export interface IUserPopulated {
  userId: string;
  /** Tizimga kirish logini (admin ro'yxatida) */
  login?: string;
  personal: IPersonal;
  job: IJob;
  auth?: any;
  devices?: any[];
}

export interface Approver {
  userId: string;
  fullName: string;
  militaryRank: string;
  position: string;
}

export interface DocumentFormValues {
  editorContent: string;
  grifi: string;
  nomi: string;
  ilovaId?: string;
  selectedRegions: string[];
  imzoMain: Approver | null; // asosiy tasdiqlovchi
  imzoAll: Approver[]; // qo‘shimcha tasdiqlovchilar
  buyruqSender: IUserPopulated | null;
  buyruqReceivers: IUserPopulated[];
  xatSender: IUserPopulated | null; // '' o‘rniga null
  xatReceivers: IUserPopulated[];
  attachmentText: string[]; // ilova matnlari
}
