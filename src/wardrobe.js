import tracksuitHead from '../assets/pedestrians/tracksuit-head.png'
import tracksuitClothes from '../assets/pedestrians/tracksuit-clothes.png'
import coralTeeHead from '../assets/pedestrians/coral-tee-head.png'
import coralTeeClothes from '../assets/pedestrians/coral-tee-clothes.png'
import burgundyPoloHead from '../assets/pedestrians/burgundy-polo-head.png'
import burgundyPoloClothes from '../assets/pedestrians/burgundy-polo-clothes.png'
import stripedBoyHead from '../assets/pedestrians/striped-boy-head.png'
import stripedBoyClothes from '../assets/pedestrians/striped-boy-clothes.png'
import mustardJacketHead from '../assets/pedestrians/mustard-jacket-head.png'
import mustardJacketClothes from '../assets/pedestrians/mustard-jacket-clothes.png'
import officeTieHead from '../assets/pedestrians/office-tie-head.png'
import officeTieClothes from '../assets/pedestrians/office-tie-clothes.png'
import tealStripeHead from '../assets/pedestrians/teal-stripe-head.png'
import tealStripeClothes from '../assets/pedestrians/teal-stripe-clothes.png'
import rustHoodieHead from '../assets/pedestrians/rust-hoodie-head.png'
import rustHoodieClothes from '../assets/pedestrians/rust-hoodie-clothes.png'
import magentaTrackHead from '../assets/pedestrians/magenta-track-head.png'
import magentaTrackClothes from '../assets/pedestrians/magenta-track-clothes.png'
import roadWorkerHead from '../assets/pedestrians/road-worker-head.png'
import roadWorkerClothes from '../assets/pedestrians/road-worker-clothes.png'
import pinkHoodieGirlHead from '../assets/pedestrians/pink-hoodie-girl-head.png'
import pinkHoodieGirlClothes from '../assets/pedestrians/pink-hoodie-girl-clothes.png'
import oliveJacketHead from '../assets/pedestrians/olive-jacket-head.png'
import oliveJacketClothes from '../assets/pedestrians/olive-jacket-clothes.png'
import tealRunnerHead from '../assets/pedestrians/teal-runner-head.png'
import tealRunnerClothes from '../assets/pedestrians/teal-runner-clothes.png'
import sandTeeHead from '../assets/pedestrians/sand-tee-head.png'
import sandTeeClothes from '../assets/pedestrians/sand-tee-clothes.png'
import mauveJacketHead from '../assets/pedestrians/mauve-jacket-head.png'
import mauveJacketClothes from '../assets/pedestrians/mauve-jacket-clothes.png'
import redHoodieHead from '../assets/pedestrians/red-hoodie-head.png'
import redHoodieClothes from '../assets/pedestrians/red-hoodie-clothes.png'
import bags from '../assets/pedestrians/bags.png'
import hats from '../assets/pedestrians/hats.png'

const outfits = {
  tracksuit: [tracksuitHead, tracksuitClothes],
  'coral-tee': [coralTeeHead, coralTeeClothes],
  'burgundy-polo': [burgundyPoloHead, burgundyPoloClothes],
  'striped-boy': [stripedBoyHead, stripedBoyClothes],
  'mustard-jacket': [mustardJacketHead, mustardJacketClothes],
  'office-tie': [officeTieHead, officeTieClothes],
  'teal-stripe': [tealStripeHead, tealStripeClothes],
  'rust-hoodie': [rustHoodieHead, rustHoodieClothes],
  'magenta-track': [magentaTrackHead, magentaTrackClothes],
  'road-worker': [roadWorkerHead, roadWorkerClothes],
  'pink-hoodie-girl': [pinkHoodieGirlHead, pinkHoodieGirlClothes],
  'olive-jacket': [oliveJacketHead, oliveJacketClothes],
  'teal-runner': [tealRunnerHead, tealRunnerClothes],
  'sand-tee': [sandTeeHead, sandTeeClothes],
  'mauve-jacket': [mauveJacketHead, mauveJacketClothes],
  'red-hoodie': [redHoodieHead, redHoodieClothes],
}

export async function loadWardrobe(load) {
  const [bagSheet, hatSheet, ...sheets] = await Promise.all([bags, hats, ...Object.values(outfits).flat()].map((url) => load(url)))
  return {
    bags: bagSheet,
    hats: hatSheet,
    outfits: Object.fromEntries(Object.keys(outfits).map((name, i) => [name, sheets.slice(i * 2, i * 2 + 2)])),
  }
}
