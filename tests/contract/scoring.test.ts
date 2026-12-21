import { rank } from '../../src/scoring/index.js';
import type { RankFn } from '../../src/scoring/index.js';
import { describeRankContract } from './scoring.contract.js';

describeRankContract('witcore/scoring', rank satisfies RankFn);
