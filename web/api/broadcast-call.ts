import exotelDialHandler from './exotel-dial.js';

export default async function handler(req: any, res: any) {
  return exotelDialHandler(req, res);
}
