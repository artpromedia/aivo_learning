import {shopBusiness} from './shop-policies';

export const MAIN_SITE_URL = (process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? shopBusiness.mainSite).replace(/\/$/, '');
