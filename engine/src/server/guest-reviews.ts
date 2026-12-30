import { RequestError } from "octokit";
import { GUEST_REVIEWS } from "../settings/paths.ts";
import { type GuestLimits, isCount, isRate, type Rate, type Unit } from "../settings/guests.ts";
import type { HomeRepository } from "./home-repository.ts";

const QUIET_TIME = 2 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const ONE_DAY = 24 * ONE_HOUR;
const KEPT = 90 * ONE_DAY;

const LENGTHS: Record<Unit, number> = {
  hour: ONE_HOUR,
  day: ONE_DAY,
  week: 7 * ONE_DAY,
  month: 30 * ONE_DAY,
};

const MOST_TRIES = 8;
const LONGEST_PAUSE = 300;

type GuestPull = { repository: string; number: number; guest: number };

type GuestReview = GuestPull & { at: string };

type Request = { pull: GuestPull; pushedAt: number; limits: GuestLimits };

type Change<T> = { reviews: GuestReview[] | null; result: T };

type Place = GuestReview | "covered" | "limited";

export class GuestReviews {
  private readonly home: HomeRepository;

  constructor(home: HomeRepository) {
    this.home = home;
  }

  takePlace({ pull, pushedAt, limits }: Request): Promise<Place> {
    return this.change<Place>((reviews) => {
      const now = Date.now();
      const ofPull = reviews.filter((review) => isSamePull(review, pull));

      if (ofPull.some(({ at }) => Date.parse(at) > pushedAt - QUIET_TIME)) {
        return { reviews: null, result: "covered" };
      }

      const byGuest = reviews.filter(({ guest }) => guest === pull.guest);

      const isFull =
        !isCount(limits.perPull) ||
        ofPull.length >= limits.perPull ||
        isUsedUp(limits.perGuest, byGuest) ||
        isUsedUp(limits.together, reviews);

      if (isFull) {
        return { reviews: null, result: "limited" };
      }

      const place = { ...pull, at: new Date(now).toISOString() };
      const kept = reviews.filter(({ at }) => Date.parse(at) > now - KEPT);
      return { reviews: [...kept, place], result: place };
    });
  }

  async giveBack(place: GuestReview) {
    await this.change((reviews) => ({
      reviews: reviews.filter((review) => !isSamePull(review, place) || review.at !== place.at),
      result: undefined,
    }));
  }

  private async change<T>(change: (reviews: GuestReview[]) => Change<T>): Promise<T> {
    for (let tries = 1; ; tries += 1) {
      const { text, sha } = await this.home.readFile(GUEST_REVIEWS);
      const { reviews, result } = change(text === "" ? [] : JSON.parse(text));

      if (reviews === null) {
        return result;
      }

      try {
        await this.home.saveFile({
          path: GUEST_REVIEWS,
          message: "Count the reviews of guests",
          text: `${JSON.stringify(reviews, null, 2)}\n`,
          sha,
        });

        return result;
      } catch (error) {
        if (!isConflict(error) || tries === MOST_TRIES) {
          throw error;
        }
      }

      await new Promise((resolve) => setTimeout(resolve, Math.random() * LONGEST_PAUSE));
    }
  }
}

function isUsedUp(limit: Rate, reviews: GuestReview[]): boolean {
  if (!isRate(limit)) {
    return true;
  }

  const start = Date.now() - LENGTHS[limit.unit];
  return reviews.filter(({ at }) => Date.parse(at) > start).length >= limit.count;
}

function isSamePull(one: GuestPull, other: GuestPull): boolean {
  return one.repository === other.repository && one.number === other.number;
}

function isConflict(error: unknown): boolean {
  return error instanceof RequestError && (error.status === 409 || error.status === 422);
}
