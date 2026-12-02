/**
 * O'zbekiston hududlari: viloyat → shahar va tumanlar (shahobcha admini xodim qo'shganda
 * «Hudud» ro'yxati). Viloyat nomlari lib/registrationConstants.ts dagi `provinces` bilan bir xil.
 */

type Region = { title: string; items: string[] };

const t = (names: string[]) => names.map((n) => `${n} tumani`);

const REGIONS: Record<string, Region> = {
  Andijon: {
    title: 'Andijon viloyati',
    items: [
      'Andijon viloyati',
      'Andijon shahri',
      'Xonobod shahri',
      ...t(['Andijon', 'Asaka', 'Baliqchi', 'Bo‘ston', 'Buloqboshi', 'Izboskan', 'Jalaquduq', 'Xo‘jaobod', 'Qo‘rg‘ontepa', 'Marhamat', 'Oltinko‘l', 'Paxtaobod', 'Shahrixon', 'Ulug‘nor']),
    ],
  },
  Buxoro: {
    title: 'Buxoro viloyati',
    items: [
      'Buxoro viloyati',
      'Buxoro shahri',
      'Kogon shahri',
      ...t(['Buxoro', 'G‘ijduvon', 'Jondor', 'Kogon', 'Olot', 'Peshku', 'Qorako‘l', 'Qorovulbozor', 'Romitan', 'Shofirkon', 'Vobkent']),
    ],
  },
  'Farg‘ona': {
    title: 'Farg‘ona viloyati',
    items: [
      'Farg‘ona viloyati',
      'Farg‘ona shahri',
      'Marg‘ilon shahri',
      'Qo‘qon shahri',
      'Quvasoy shahri',
      ...t(['Beshariq', 'Bog‘dod', 'Buvayda', 'Dang‘ara', 'Farg‘ona', 'Furqat', 'Qo‘shtepa', 'Quva', 'Rishton', 'So‘x', 'Toshloq', 'Uchko‘prik', 'O‘zbekiston', 'Oltiariq', 'Yozyovon']),
    ],
  },
  Jizzax: {
    title: 'Jizzax viloyati',
    items: [
      'Jizzax viloyati',
      'Jizzax shahri',
      ...t(['Arnasoy', 'Baxmal', 'Do‘stlik', 'Forish', 'G‘allaorol', 'Sharof Rashidov', 'Mirzacho‘l', 'Paxtakor', 'Yangiobod', 'Zafarobod', 'Zarbdor', 'Zomin']),
    ],
  },
  Qashqadaryo: {
    title: 'Qashqadaryo viloyati',
    items: [
      'Qashqadaryo viloyati',
      'Qarshi shahri',
      'Shahrisabz shahri',
      ...t(['Chiroqchi', 'Dehqonobod', 'G‘uzor', 'Qamashi', 'Qarshi', 'Kasbi', 'Kitob', 'Koson', 'Ko‘kdala', 'Mirishkor', 'Muborak', 'Nishon', 'Shahrisabz', 'Yakkabog‘']),
    ],
  },
  'Qoraqalpog‘iston': {
    title: 'Qoraqalpog‘iston Respublikasi',
    items: [
      'Qoraqalpog‘iston Respublikasi',
      'Nukus shahri',
      'Taxiatosh shahri',
      ...t(['Amudaryo', 'Beruniy', 'Bo‘zatov', 'Chimboy', 'Ellikqal‘a', 'Kegeyli', 'Mo‘ynoq', 'Nukus', 'Qanliko‘l', 'Qo‘ng‘irot', 'Qorao‘zak', 'Shumanay', 'Taxtako‘pir', 'To‘rtko‘l', 'Xo‘jayli']),
    ],
  },
  Navoiy: {
    title: 'Navoiy viloyati',
    items: [
      'Navoiy viloyati',
      'Navoiy shahri',
      'Zarafshon shahri',
      'G‘ozg‘on shahri',
      ...t(['Karmana', 'Konimex', 'Qiziltepa', 'Navbahor', 'Nurota', 'Tomdi', 'Uchquduq', 'Xatirchi']),
    ],
  },
  Namangan: {
    title: 'Namangan viloyati',
    items: [
      'Namangan viloyati',
      'Namangan shahri',
      ...t(['Chortoq', 'Chust', 'Davlatobod', 'Kosonsoy', 'Mingbuloq', 'Namangan', 'Norin', 'Pop', 'To‘raqo‘rg‘on', 'Uchqo‘rg‘on', 'Uychi', 'Yangiqo‘rg‘on']),
    ],
  },
  Samarqand: {
    title: 'Samarqand viloyati',
    items: [
      'Samarqand viloyati',
      'Samarqand shahri',
      'Kattaqo‘rg‘on shahri',
      ...t(['Bulung‘ur', 'Ishtixon', 'Jomboy', 'Kattaqo‘rg‘on', 'Qo‘shrabot', 'Narpay', 'Nurobod', 'Oqdaryo', 'Pastdarg‘om', 'Paxtachi', 'Payariq', 'Samarqand', 'Toyloq', 'Urgut']),
    ],
  },
  Sirdaryo: {
    title: 'Sirdaryo viloyati',
    items: [
      'Sirdaryo viloyati',
      'Guliston shahri',
      'Yangiyer shahri',
      'Shirin shahri',
      ...t(['Boyovut', 'Guliston', 'Xovos', 'Mirzaobod', 'Oqoltin', 'Sardoba', 'Sayxunobod', 'Sirdaryo']),
    ],
  },
  Surxondaryo: {
    title: 'Surxondaryo viloyati',
    items: [
      'Surxondaryo viloyati',
      'Termiz shahri',
      ...t(['Angor', 'Bandixon', 'Boysun', 'Denov', 'Jarqo‘rg‘on', 'Qiziriq', 'Qumqo‘rg‘on', 'Muzrabot', 'Oltinsoy', 'Sariosiyo', 'Sherobod', 'Sho‘rchi', 'Termiz', 'Uzun']),
    ],
  },
  Toshkent: {
    title: 'Toshkent shahri',
    items: [
      'Toshkent shahri',
      ...t(['Bektemir', 'Chilonzor', 'Mirobod', 'Mirzo Ulug‘bek', 'Olmazor', 'Sergeli', 'Shayxontohur', 'Uchtepa', 'Yakkasaroy', 'Yashnobod', 'Yangihayot', 'Yunusobod']),
    ],
  },
  'Toshkent viloyati': {
    title: 'Toshkent viloyati',
    items: [
      'Toshkent viloyati',
      'Nurafshon shahri',
      'Angren shahri',
      'Bekobod shahri',
      'Chirchiq shahri',
      'Olmaliq shahri',
      'Ohangaron shahri',
      'Yangiyo‘l shahri',
      ...t(['Bekobod', 'Bo‘stonliq', 'Bo‘ka', 'Chinoz', 'Qibray', 'Ohangaron', 'Oqqo‘rg‘on', 'Parkent', 'Piskent', 'Quyichirchiq', 'O‘rtachirchiq', 'Yangiyo‘l', 'Yuqorichirchiq', 'Zangiota', 'Toshkent']),
    ],
  },
  Xorazm: {
    title: 'Xorazm viloyati',
    items: [
      'Xorazm viloyati',
      'Urganch shahri',
      'Xiva shahri',
      ...t(['Bog‘ot', 'Gurlan', 'Xonqa', 'Hazorasp', 'Xiva', 'Qo‘shko‘pir', 'Shovot', 'Urganch', 'Yangiariq', 'Yangibozor', 'Tuproqqal‘a']),
    ],
  },
};

export type DistrictGroup = { title: string; items: string[] };

/**
 * Viloyat bo'yicha tanlanadigan hududlar. Toshkent shahri va Toshkent viloyati bir-biriga yaqin,
 * shuning uchun ikkalasi uchun ham shahar va viloyat ro'yxati birga ko'rsatiladi.
 */
export function districtGroupsFor(province: string): DistrictGroup[] {
  if (province === 'Toshkent' || province === 'Toshkent viloyati') {
    return [REGIONS['Toshkent'], REGIONS['Toshkent viloyati']];
  }
  const region = REGIONS[province];
  return region ? [region] : [];
}

/** Tanlangan hudud shu viloyat ro'yxatida bormi */
export function isDistrictOf(province: string, district: string): boolean {
  return districtGroupsFor(province).some((g) => g.items.includes(district));
}
