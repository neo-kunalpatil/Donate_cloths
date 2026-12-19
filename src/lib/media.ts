// Bundled static ES imports guarantee images always render across dev, preview, and production routes
import heroBlanketStackImg from '../assets/images/blanket_hero_stack_1797652349423.jpg';
import foldedBlueBlanketImg from '../assets/images/folded_blue_blanket_1797652350288.jpg';
import winterPufferJacketImg from '../assets/images/winter_puffer_jacket_1797652351393.jpg';
import donorBannerBlanketsImg from '../assets/images/donor_banner_blankets_1797652351593.jpg';
import communityWarmthHandsImg from '../assets/images/community_warmth_hands_1797652351526.jpg';
import ngoVolunteersWinterImg from '../assets/images/ngo_volunteers_winter_1797653651092.jpg';

export const MEDIA = {
  heroBlanketStack: heroBlanketStackImg,
  foldedBlueBlanket: foldedBlueBlanketImg,
  winterPufferJacket: winterPufferJacketImg,
  donorBannerBlankets: donorBannerBlanketsImg,
  communityWarmthHands: communityWarmthHandsImg,
  ngoVolunteersWinter: ngoVolunteersWinterImg,
  ngoDonorGiving: donorBannerBlanketsImg,
  ngoShelterCare: communityWarmthHandsImg,
} as const;

export const DEFAULT_WAREHOUSE_ADDRESS = 'Blanket Run Collection Center, Central Relief Hub, Sector 4';
export const DEFAULT_WAREHOUSE_AREA = 'Central Relief Hub';
export const ADMIN_EMAIL = 'patilkrishu3435@gmail.com';
