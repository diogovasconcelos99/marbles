import {
  byId,
  constructorStandings,
  overallPace,
  teamOfDriver,
  type Career,
  type PlayerMarket,
} from '../../../engine';
import { namesOf } from '../../shared/names';

export interface OfferTeammate {
  readonly driverId: string;
  readonly name: string;
  /** Debug: their overall pace in the finished season, before the winter's ageing. */
  readonly overallPace: number;
}

export interface OfferRow {
  readonly teamId: string;
  readonly teamName: string;
  /** The team the player raced for in the finished season. */
  readonly isCurrentTeam: boolean;
  /** Debug: the car rating for the new season, after the winter's development. */
  readonly carRating: number;
  /** Where that car ranks among the new season's cars: 1 for the best. */
  readonly carRank: number;
  /** Debug: the chance one of the team's cars finishes a race in the new season. */
  readonly reliability: number;
  /**
   * The team's position in the finished season's constructors' standings. Null for a team that
   * did not race it.
   */
  readonly lastPosition: number | null;
  /** Drivers who stay at the team. Empty when every other seat is still open. */
  readonly teammates: readonly OfferTeammate[];
  /** The contract's length in seasons, counting the new one. */
  readonly seasons: number;
  /** The contract's last season. */
  readonly contractUntil: number;
}

export interface OffersView {
  /** The season the offers are for. */
  readonly year: number;
  readonly driverName: string;
  /** Best car first. */
  readonly rows: readonly OfferRow[];
  /** The player's last winter to find a seat: unless they sign, they retire. */
  readonly lastChance: boolean;
}

/** The player's offers for the season after the finished one, as the Offers screen shows them. */
export function offersView(career: Career, { offers, lastChance }: PlayerMarket): OffersView {
  const { world, season } = career;
  const names = namesOf(career);
  const year = season.year + 1;
  const currentTeamId = teamOfDriver(season, career.playerDriverId);
  const constructors = constructorStandings(season, world.points);

  return {
    year,
    driverName: names.driver(career.playerDriverId),
    lastChance,
    rows: offers.map((offer) => ({
      teamId: offer.teamId,
      teamName: names.team(offer.teamId),
      isCurrentTeam: offer.teamId === currentTeamId,
      carRating: offer.carRating,
      carRank: offer.carRank,
      reliability: offer.reliability,
      lastPosition: constructors.find(({ id }) => id === offer.teamId)?.position ?? null,
      teammates: offer.teammateIds.map((driverId) => {
        const driver = byId(world.drivers, driverId);
        if (!driver) throw new RangeError(`Unknown teammate ${driverId}`);
        return { driverId, name: names.driver(driverId), overallPace: overallPace(driver) };
      }),
      seasons: offer.contractUntil - year + 1,
      contractUntil: offer.contractUntil,
    })),
  };
}
