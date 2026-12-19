// ANALYTICS_REVIEW_FOUNDATION_V17: preserves all V16 release-priority analytics and
// recognizes the simplified user-facing Source: OpenAI label as MODEL_KNOWLEDGE.
// 
// ANALYTICS_REVIEW_FOUNDATION_V17: R1 release-priority analytics over V15. Preserves review rounds, grouping, feedback, duplicate handling, provider/cost tracking, and persistent storage; adds high-use category, device, speed-band, execution-path, cache-status, and source-tier statistics so beta usage can guide release priorities.
// V13/V14 behavior is consolidated into the V15 grouping and feedback boundary.
// ANALYTICS_REVIEW_FOUNDATION_V12: records whether expandable details were available and reviewed before tester feedback was saved; preserves all V11 storage, rounds, grouping, and review behavior.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const LOCKS_HELD = new Set(); // history locks this process holds right now
const { createHistoryDays, shaFile, statOf, writeAll, writeFileSafely } = require('./history-days.cjs');

const MODULE_VERSION = 'ANALYTICS_REVIEW_FOUNDATION_V27';
const REVIEW_REASONS = Object.freeze([
  'Seems incorrect',
  'Missing important information',
  'Source problem',
  'Confusing or unclear',
  'Other',
  'Needs Improvement',
  'Incorrect'
]);
const FEEDBACK_RATINGS = Object.freeze(['Acceptable', 'Needs Improvement', 'Incorrect']);
const HUMAN_VERDICTS = Object.freeze(['', 'Valid', 'Incorrect', 'Questionable']);
const RETEST_RESULTS = Object.freeze(['', 'Not retested', 'Passed', 'Failed', 'Partial']);
const ISSUE_CATEGORIES = Object.freeze([
  '',
  'Accuracy',
  'Missing information',
  'Source',
  'Clarity',
  'Routing or classification',
  'Failure or timeout',
  'Duplicate',
  'Other'
]);

function clean(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function text(value) {
  return String(value == null ? '' : value);
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function nonNegativeNumber(value, fallback) {
  const number = finiteNumber(value, fallback);
  return number >= 0 ? number : fallback;
}

function roundMoney(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 1000000) / 1000000 : null;
}

function clone(value) {
  if (!value || typeof value !== 'object') return value;
  try { return JSON.parse(JSON.stringify(value)); } catch (_error) { return value; }
}

function validDate(value) {
  return Number.isFinite(Date.parse(value || ''));
}

function safeIso(value) {
  return validDate(value) ? new Date(value).toISOString() : '';
}

function timestampMilliseconds(value) {
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function safeFilenameText(value) {
  return clean(value).replace(/[\r\n\t]+/g, ' ').slice(0, 240);
}

function domainFromUrl(value) {
  try { return new URL(String(value || '')).hostname.replace(/^www\./i, '').toLowerCase(); }
  catch (_error) { return ''; }
}

function eventId() {
  return Date.now().toString(36) + '-' + crypto.randomBytes(6).toString('hex');
}

function hash(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function normalizeDuplicateText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/https?:\/\/[^\s]+/g, function (url) {
      try {
        const parsed = new URL(url);
        parsed.hash = '';
        return parsed.toString().replace(/\/$/, '');
      } catch (_error) {
        return url;
      }
    })
    .replace(/\b(?:please|could you|would you|can you|tell me|show me|help me|i want to know|i would like to know)\b/g, ' ')
    .replace(/[^\p{L}\p{N}:/._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// The comparable form of a text, worked out once. Comparing every pair from scratch took 4 seconds at 345 scans (v5127).
// Same numbers as before: words and letter pairs come from the twice-cleaned text, exactly as the old code compared them.
function textShape(value) {
  const first = normalizeDuplicateText(value);
  const again = normalizeDuplicateText(first);
  const pairs = new Float64Array(Math.max(0, again.length - 1));
  for (let index = 0; index < pairs.length; index += 1) pairs[index] = again.charCodeAt(index) * 65536 + again.charCodeAt(index + 1);
  return { text: first, words: new Set(again.split(/\s+/).filter(Boolean)), pairs: pairs.sort() };
}

function shapeScore(left, right) {
  if (!left.text || !right.text) return 0;
  if (left.text === right.text) return 1;
  const small = Math.min(left.words.size, right.words.size);
  let shared = 0;
  if (small) left.words.forEach(function (word) { if (right.words.has(word)) shared += 1; });
  const tokenScore = small ? shared / (left.words.size + right.words.size - shared) : 0;
  const containmentScore = small >= 4 ? shared / small * 0.94 : 0;
  const a = left.pairs, b = right.pairs;
  let i = 0, j = 0, matches = 0;
  // Letter pairs can only matter when the lengths are close enough to reach 0.82; below that the score is under the limit anyway.
  if (a.length && b.length && 2 * Math.min(a.length, b.length) / (a.length + b.length) * 0.96 >= 0.82) {
    const needed = 0.82 / 0.96 * (a.length + b.length) / 2;
    while (i < a.length && j < b.length) {
      if (matches + Math.min(a.length - i, b.length - j) < needed - 1) { matches = 0; break; }
      if (a[i] === b[j]) { matches += 1; i += 1; j += 1; } else if (a[i] < b[j]) i += 1; else j += 1;
    }
  }
  const characterScore = a.length && b.length ? 2 * matches / (a.length + b.length) : 0;
  return Math.max(tokenScore, characterScore * 0.96, containmentScore);
}

function isNonQualifyingOutcome(event) {
  const outcomeValue = clean(event && event.outcome || '').toUpperCase();
  return outcomeValue === 'CLARIFICATION_REQUIRED' || outcomeValue === 'INVALID_INPUT' || outcomeValue === 'INVALID_REQUEST';
}

function isMediaReviewEvent(event) {
  const source = event && typeof event === 'object' ? event : {};
  return !!clean(source.mediaSha256 || source.mediaFilename || '') || /^AI media detection scan:/i.test(clean(source.inputExact || ''));
}

function mediaFilenameFromEvent(event) {
  const source = event && typeof event === 'object' ? event : {};
  const explicit = safeFilenameText(source.mediaFilename || '');
  if (explicit) return explicit;
  const match = text(source.inputExact || '').match(/^AI media detection scan:\s*(.+)$/i);
  return match ? safeFilenameText(match[1]) : '';
}

function canonicalLegacyMediaFilename(eventOrFilename) {
  const raw = typeof eventOrFilename === 'string'
    ? safeFilenameText(eventOrFilename)
    : mediaFilenameFromEvent(eventOrFilename);
  if (!raw) return '';
  let filename = path.basename(raw).normalize('NFKC').toLocaleLowerCase('en-US').trim();
  const dotIndex = filename.lastIndexOf('.');
  const extension = dotIndex > 0 ? filename.slice(dotIndex) : '';
  let stem = dotIndex > 0 ? filename.slice(0, dotIndex) : filename;
  stem = stem
    .replace(/\s*\(\d+\)\s*$/g, '')
    .replace(/\s*-\s*copy(?:\s*\(\d+\))?\s*$/g, '')
    .replace(/\s+copy(?:\s*\(\d+\))?\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stem ? stem + extension : '';
}

function mediaShaGroupKey(event) {
  const value = clean(event && event.mediaSha256 || '').toLocaleLowerCase('en-US');
  return value ? 'sha256:' + value : '';
}

function legacyMediaFilenameGroupKey(eventOrFilename) {
  const value = canonicalLegacyMediaFilename(eventOrFilename);
  return value ? 'filename:' + value : '';
}

function eventVisibleResult(event) {
  const source = event && typeof event === 'object' ? event : {};
  return text(source.frontendVisibleResultExact || source.userVisibleResultExact || source.resultTextExact || '');
}

function resultFingerprint(event) {
  const normalized = clean(eventVisibleResult(event)).toLocaleLowerCase('en-US');
  return normalized ? hash(normalized) : '';
}

function eventAutomaticReasons(event) {
  const source = event && typeof event === 'object' ? event : {};
  const reasons = uniqueFlags([].concat(source.qualityFlags || [], source.failureCategory || []));
  if (!reasons.length && (source.automaticFlag || source.reviewRequired)) reasons.push('REVIEW_SUGGESTED');
  return reasons;
}

function latestByTimestamp(values) {
  return (Array.isArray(values) ? values : []).reduce(function (latest, value) {
    if (!latest || String(value.timestamp || '') > String(latest.timestamp || '')) return value;
    return latest;
  }, null);
}

// countsOnly: the totals need each group's ids and flags, not copies of every scan in it.
function groupReviewEvents(sourceEvents, countsOnly) {
  const sorted = (Array.isArray(sourceEvents) ? sourceEvents : []).slice().sort(function (a, b) {
    return String(a.timestamp || '').localeCompare(String(b.timestamp || ''));
  });
  const groups = [];
  const exactInputGroups = new Map();
  const exactMediaShaGroups = new Map();
  const legacyMediaFilenameGroups = new Map();

  sorted.forEach(function (event) {
    if (!event || typeof event !== 'object') return;
    const normalized = clean(event.inputNormalized || normalizeDuplicateText(event.inputExact || ''));
    const inputHash = normalized ? hash(normalized) : clean(event.inputHash || '');
    const mediaEvent = isMediaReviewEvent(event);
    const mediaShaKey = mediaShaGroupKey(event);
    const legacyMediaKey = legacyMediaFilenameGroupKey(event);
    let shape = null;
    let group = mediaShaKey ? exactMediaShaGroups.get(mediaShaKey) : null;
    if (!group && legacyMediaKey) group = legacyMediaFilenameGroups.get(legacyMediaKey) || null;
    if (!group && inputHash && (!mediaEvent || legacyMediaKey)) group = exactInputGroups.get(inputHash) || null;

    if (!group && normalized && !isMediaReviewEvent(event) && normalized.length >= 12) {
      for (let index = groups.length - 1, checked = 0; index >= 0 && checked < 400; index -= 1, checked += 1) {
        const candidate = groups[index];
        if (candidate.mediaOnly) continue;
        if (!shape) shape = textShape(normalized);
        if (shapeScore(shape, candidate.shape || (candidate.shape = textShape(candidate.matchInput))) >= 0.82) {
          group = candidate;
          break;
        }
      }
    }

    if (!group) {
      group = {
        groupId: clean(event.eventId) || eventId(),
        matchInput: normalized,
        shape: shape,
        mediaOnly: mediaEvent,
        attempts: []
      };
      groups.push(group);
    }
    group.attempts.push(event);
    if (inputHash && (!mediaEvent || legacyMediaKey)) exactInputGroups.set(inputHash, group);
    if (mediaShaKey) exactMediaShaGroups.set(mediaShaKey, group);
    if (legacyMediaKey) legacyMediaFilenameGroups.set(legacyMediaKey, group);
  });

  return groups.map(function (group) {
    const attempts = group.attempts.slice().sort(function (a, b) { return String(a.timestamp || '').localeCompare(String(b.timestamp || '')); });
    const unreviewedAttempts = attempts.filter(function (event) { return !(event.review && event.review.reviewed); });
    const activeAttempts = unreviewedAttempts.length ? unreviewedAttempts : attempts;
    const userFlagLatestByTester = new Map();
    const feedbackLatestByTester = new Map();
    activeAttempts.forEach(function (event) {
      if (event.testerFeedback && FEEDBACK_RATINGS.includes(clean(event.testerFeedback.rating))) {
        const testerKey = clean(event.testerId || event.testerName || 'unknown');
        const existing = feedbackLatestByTester.get(testerKey);
        const feedbackTime = clean(event.testerFeedback.submittedAt || event.timestamp || '');
        const existingTime = existing ? clean(existing.testerFeedback.submittedAt || existing.timestamp || '') : '';
        if (!existing || feedbackTime >= existingTime) feedbackLatestByTester.set(testerKey, event);
      }
      if (!(event.userFlag && event.userFlag.flagged)) return;
      const testerKey = clean(event.testerId || event.testerName || 'unknown');
      const existing = userFlagLatestByTester.get(testerKey);
      const flagTime = clean(event.userFlag.flaggedAt || event.timestamp || '');
      const existingTime = existing ? clean(existing.userFlag.flaggedAt || existing.timestamp || '') : '';
      if (!existing || flagTime >= existingTime) userFlagLatestByTester.set(testerKey, event);
    });
    const userFlagEvents = Array.from(userFlagLatestByTester.values()).sort(function (a, b) {
      return String(b.userFlag && b.userFlag.flaggedAt || b.timestamp || '').localeCompare(String(a.userFlag && a.userFlag.flaggedAt || a.timestamp || ''));
    });
    const automaticEvents = activeAttempts.filter(function (event) {
      return eventAutomaticReasons(event).length > 0;
    });
    const fingerprints = Array.from(new Set(activeAttempts.map(resultFingerprint).filter(Boolean)));
    const aggregateReasons = uniqueFlags(automaticEvents.reduce(function (all, event) {
      return all.concat(eventAutomaticReasons(event));
    }, []));
    if (fingerprints.length > 1) aggregateReasons.unshift('REPEATED_SCAN_RESULT_CHANGED');
    const representative = latestByTimestamp(userFlagEvents) || latestByTimestamp(automaticEvents) || latestByTimestamp(activeAttempts) || latestByTimestamp(attempts) || attempts[0];
    const firstSeenAt = attempts[0] && attempts[0].timestamp || '';
    const lastSeenAt = attempts[attempts.length - 1] && attempts[attempts.length - 1].timestamp || firstSeenAt;
    const pendingSinceAt = (unreviewedAttempts[0] && unreviewedAttempts[0].timestamp) || lastSeenAt;
    const testerFeedbacks = Array.from(feedbackLatestByTester.values()).sort(function (a, b) {
      return String(b.testerFeedback && b.testerFeedback.submittedAt || b.timestamp || '').localeCompare(String(a.testerFeedback && a.testerFeedback.submittedAt || a.timestamp || ''));
    }).map(function (event) {
      return {
        testerId: clean(event.testerId || ''),
        testerName: clean(event.testerName || 'Unknown tester'),
        rating: clean(event.testerFeedback && event.testerFeedback.rating || ''),
        comment: text(event.testerFeedback && event.testerFeedback.comment || '').slice(0, 4000),
        submittedAt: safeIso(event.testerFeedback && event.testerFeedback.submittedAt || event.timestamp),
        additionalInformationAvailable: event.testerFeedback && event.testerFeedback.additionalInformationAvailable === true ? true : (event.testerFeedback && event.testerFeedback.additionalInformationAvailable === false ? false : null),
        additionalInformationOpenedBeforeRating: event.testerFeedback && event.testerFeedback.additionalInformationOpenedBeforeRating === true ? true : (event.testerFeedback && event.testerFeedback.additionalInformationOpenedBeforeRating === false ? false : null),
        additionalInformationOpenedBeforeSave: event.testerFeedback && event.testerFeedback.additionalInformationOpenedBeforeSave === true ? true : (event.testerFeedback && event.testerFeedback.additionalInformationOpenedBeforeSave === false ? false : null),
        additionalInformationReviewPrompted: event.testerFeedback && event.testerFeedback.additionalInformationReviewPrompted === true ? true : (event.testerFeedback && event.testerFeedback.additionalInformationReviewPrompted === false ? false : null)
      };
    });
    const userFlags = userFlagEvents.map(function (event) {
      return {
        testerId: clean(event.testerId || ''),
        testerName: clean(event.testerName || 'Unknown tester'),
        reason: clean(event.userFlag && event.userFlag.reason || ''),
        otherText: text(event.userFlag && event.userFlag.otherText || '').slice(0, 4000),
        flaggedAt: safeIso(event.userFlag && event.userFlag.flaggedAt || event.timestamp),
        fromFeedback: event.userFlag && event.userFlag.fromFeedback === true
      };
    });
    const copy = countsOnly ? { review: representative.review } : clone(representative) || {};
    copy.reviewGroupId = group.groupId;
    copy.reviewEventIds = attempts.map(function (event) { return event.eventId; }).filter(Boolean);
    copy.attemptCount = attempts.length;
    if (!countsOnly) copy.attempts = attempts.map(function (attempt) { return clone(attempt); });
    copy.unreviewedAttemptCount = unreviewedAttempts.length;
    copy.firstSeenAt = firstSeenAt;
    copy.lastSeenAt = lastSeenAt;
    copy.pendingSinceAt = pendingSinceAt;
    copy.displayTimestamp = representative && representative.timestamp || pendingSinceAt;
    copy.resultVariantCount = fingerprints.length;
    copy.testerFeedbacks = testerFeedbacks;
    copy.testerFeedback = testerFeedbacks.length ? {
      rating: testerFeedbacks[0].rating,
      comment: testerFeedbacks[0].comment,
      submittedAt: testerFeedbacks[0].submittedAt,
      additionalInformationAvailable: testerFeedbacks[0].additionalInformationAvailable,
      additionalInformationOpenedBeforeRating: testerFeedbacks[0].additionalInformationOpenedBeforeRating,
      additionalInformationOpenedBeforeSave: testerFeedbacks[0].additionalInformationOpenedBeforeSave,
      additionalInformationReviewPrompted: testerFeedbacks[0].additionalInformationReviewPrompted
    } : normalizeTesterFeedback(null);
    copy.userFlags = userFlags;
    copy.userFlag = userFlags.length ? {
      flagged: true,
      reason: userFlags[0].reason,
      otherText: userFlags[0].otherText,
      flaggedAt: userFlags[0].flaggedAt,
      fromFeedback: userFlags[0].fromFeedback === true
    } : { flagged: false, reason: '', otherText: '', flaggedAt: '', fromFeedback: false };
    copy.qualityFlags = aggregateReasons;
    copy.failureCategory = aggregateReasons[0] || '';
    copy.automaticFlag = aggregateReasons.length > 0;
    copy.reviewRequired = aggregateReasons.length > 0;
    copy.review = Object.assign({}, copy.review || {}, { reviewed: unreviewedAttempts.length === 0 });
    copy.qualifyingScan = true;
    return copy;
  });
}

function parseContracts(body) {
  const contracts = [];
  String(body || '').split(/\r?\n/).forEach(function (line) {
    const match = line.match(/^AIV_RESULT_CONTRACT:\s*(\{.*\})\s*$/);
    if (!match) return;
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed && typeof parsed === 'object') contracts.push(parsed);
    } catch (_error) {}
  });
  return contracts;
}

function headerRoute(body) {
  const match = String(body || '').match(/(?:^|\|)\s*route=([^|\r\n]+)/i);
  return clean(match && match[1] || '');
}

function inputType(input, optionType) {
  if (clean(optionType)) return clean(optionType);
  const source = clean(input);
  const urls = source.match(/https?:\/\/[^\s]+/gi) || [];
  if (urls.length) {
    if (urls.some(function (url) { return /(?:youtube\.com|youtu\.be)/i.test(url); })) return 'VIDEO_URL';
    return urls.length > 1 ? 'MULTI_URL' : 'SPECIFIC_CONTENT_URL';
  }
  if (source.length >= 1200 || source.split(/\s+/).filter(Boolean).length >= 180) return 'DOCUMENT_OR_LONG_TEXT';
  if (/\?$/.test(source) || /^(?:who|what|when|where|why|how|which|is|are|was|were|can|could|do|does|did|should|would|has|have)\b/i.test(source)) return 'QUESTION';
  return 'CLAIM_OR_STATEMENT';
}

function expectedEntityQuestion(input) {
  const question = clean(input).toLowerCase();
  return /^(?:who|where|which|what)\b/.test(question) && !/^(?:what|which)\s+(?:is|are|was|were|does|do|did|can|could|should|would|has|have)\b/.test(question);
}

function canonicalFlag(value) {
  const flag = clean(value).toUpperCase();
  if (flag === 'SOURCE_METADATA_IN_COUNTRY_ANSWER' || flag === 'SOURCE_METADATA_IN_ENTITY_ANSWER') return 'SOURCE_METADATA_IN_ENTITY_ANSWER';
  return flag;
}

function uniqueFlags(values) {
  return Array.from(new Set((Array.isArray(values) ? values : []).map(canonicalFlag).filter(Boolean)));
}

function qualityFlags(input, contract, answer) {
  const flags = [];
  const question = clean(input).toLowerCase();
  const directAnswer = clean(answer);
  const explanation = clean(contract && (contract.explanation || contract.why || contract.additionalInformation || contract.details) || '');
  if (!directAnswer) flags.push('EMPTY_DIRECT_ANSWER');
  if (/\b(?:EXPLANATION|SOURCE)\s*:/i.test(directAnswer)) flags.push('SERIALIZED_SECTION_IN_ANSWER');
  if (expectedEntityQuestion(input) && /^(?:yes|no)(?:\b|[\s—–\-:;,])/i.test(directAnswer)) flags.push('ENTITY_QUESTION_RENDERED_AS_YES_NO');
  if (/\b(?:what|which)\s+country\b/.test(question) && /^(?:wikipedia|openai model knowledge|established references|reference sources reviewed|https?:\/\/|www\.)/i.test(directAnswer)) flags.push('SOURCE_METADATA_IN_ENTITY_ANSWER');
  if (expectedEntityQuestion(input) && /^(?:wikipedia|openai model knowledge|established references|reference sources reviewed|source|sources)$/i.test(directAnswer)) flags.push('SOURCE_METADATA_IN_ENTITY_ANSWER');
  if (directAnswer && explanation) {
    const normalize = function (value) { return clean(value).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); };
    const answerNormalized = normalize(directAnswer);
    const explanationNormalized = normalize(explanation);
    if (answerNormalized.length >= 35 && explanationNormalized.length >= 35 && (explanationNormalized.startsWith(answerNormalized) || answerNormalized.startsWith(explanationNormalized))) flags.push('ANSWER_EXPLANATION_DUPLICATION');
  }
  return uniqueFlags(flags);
}

function outcome(body, contracts, errorType, aborted) {
  const raw = String(body || '');
  // T428: request diagnostics describe the optional Scripture request, not the
  // scan outcome. Keep exact stored bytes; exclude only this metadata from
  // legacy text-based outcome detection (e.g. timeoutMs is not a timeout).
  const outcomeText = raw.split(/\r?\n/).map(function (line) {
    if (!/^AIV_RESULT_CONTRACT:\s*\{/.test(line)) return line;
    try {
      const contract = JSON.parse(line.replace(/^AIV_RESULT_CONTRACT:\s*/, ''));
      if (contract.biblicalSupportRelevanceV5016) delete contract.biblicalSupportRelevanceV5016.requestDiagnostic;
      return 'AIV_RESULT_CONTRACT: ' + JSON.stringify(contract);
    } catch (_) { return line; }
  }).join('\n');
  const lower = outcomeText.toLowerCase();

  if (/CLARIFICATION_REQUIRED:\s*true/i.test(raw)) return { outcome: 'CLARIFICATION_REQUIRED', failureCategory: '' };
  if (/REQUEST_TYPE:\s*INVALID_INPUT/i.test(raw)) return { outcome: 'INVALID_INPUT', failureCategory: '' };
  if (/REQUEST_TYPE:\s*INVALID_REQUEST/i.test(raw)) return { outcome: 'INVALID_REQUEST', failureCategory: '' };
  if (aborted) return { outcome: 'ABORTED', failureCategory: 'CLIENT_ABORTED' };
  if (/final_contract_validation_failed/.test(clean(errorType))) return {outcome:'VALIDATION_FAILURE',failureCategory:'CONTRACT_VALIDATION_FAILURE'};
  if (clean(errorType)) return { outcome: 'ERROR', failureCategory: clean(errorType).slice(0, 120) || 'BACKEND_ERROR' };
  if (/timed?\s*out|timeout/.test(lower)) return { outcome: 'TIMEOUT', failureCategory: 'TIMEOUT' };
  if (/select analyze\/enter again to retry|please try again/.test(lower)) return { outcome: 'RETRY', failureCategory: 'RETRY_REQUIRED' };
  if (/not included in the current aiverify release|currently being updated to support this type of scan/.test(lower)) return { outcome: 'EARLY_RELEASE_LIMITATION', failureCategory: 'EARLY_RELEASE_LIMITATION' };
  if (!contracts.length) return { outcome: 'INVALID_RESPONSE', failureCategory: 'MISSING_RESULT_CONTRACT' };
  if (contracts.some(function (contract) { return contract && contract.contractValidated === false; })) return { outcome: 'VALIDATION_FAILURE', failureCategory: 'CONTRACT_VALIDATION_FAILURE' };
  // T465: structured, validated clarifications are completed runs, not completed answers.
  if (contracts.every(function (contract) { return contract && contract.status === 'CLARIFICATION REQUIRED' && contract.contractValidated === true && Array.isArray(contract.validationErrors) && contract.validationErrors.length === 0; })) return { outcome: 'CLARIFICATION_REQUIRED', failureCategory: '' };
  return { outcome: 'ANSWERED', failureCategory: '' };
}

function sourceTier(contract, route) {
  const value = contract && typeof contract === 'object' ? contract : {};
  const source = clean(value.source || value.sourceBasis || '');
  const url = clean(value.sourceUrl || value.primarySourceUrl || '');
  const normalizedRoute = clean(route || value.route || '').toLowerCase();
  if (/^(?:openai|openai model knowledge)$/i.test(source)) return 'MODEL_KNOWLEDGE';
  if (/scripture/i.test(source) || /local-kjv|faith\/local|scripture\/local/i.test(normalizedRoute)) return 'LOCAL_SOURCE';
  if (/live|web-search|openai-web|current/i.test(normalizedRoute)) return 'CURRENT_INFORMATION_LOOKUP';
  if (url || source) return 'EXTERNAL_REFERENCE';
  return 'UNSPECIFIED';
}

function r1DeviceType(req) {
  const ua = clean(req && req.headers && req.headers['user-agent'] || '').toLowerCase();
  if (!ua) return 'UNKNOWN';
  if (/\b(?:ipad|tablet|kindle|silk)\b/.test(ua) || (/\bandroid\b/.test(ua) && !/\bmobile\b/.test(ua))) return 'TABLET';
  if (/\b(?:iphone|ipod|android|mobile|windows phone)\b/.test(ua)) return 'PHONE';
  return 'DESKTOP';
}

function r1SpeedBand(durationMs) {
  const ms = Math.max(0, finiteNumber(durationMs, 0));
  if (ms < 2000) return 'UNDER_2S';
  if (ms < 5000) return '2_TO_5S';
  if (ms < 10000) return '5_TO_10S';
  return '10S_PLUS';
}

function r1ReleaseCategory(input, primary, route, requestKind) {
  const raw = clean(input);
  const s = raw.toLowerCase();
  const r = clean(route).toLowerCase();
  const classification = clean(primary && primary.classification || '').toLowerCase();
  const kind = clean(requestKind).toLowerCase();
  const type = inputType(raw, primary && primary.inputType || '');

  if (kind === 'ai-media' || /ai-detection|ai[_ -]?generated|ai[_ -]?altered/.test(r + ' ' + classification)) return 'AI Creation';
  if (/(?:specific_content_url|video_url|multi_url|document_or_long_text)/i.test(type) || /https?:\/\//i.test(raw) ||
      (/\b(?:check|review|verify|fact[- ]?check|analy[sz]e)\b/.test(s) && /\b(?:claim|page|webpage|video|document|article|post|url)\b/.test(s))) {
    return 'Review a Claim, Page, Video or Document';
  }
  if (/\b(?:bible|biblical|scripture|kjv|jesus|god|lord|christ|sin|verse|verses|proverbs|psalm|gospel|forgive|forgiveness)\b/.test(s) ||
      /faith|scripture|kjv|moral/.test(r + ' ' + classification)) return 'Faith & Scripture';
  if (/\b(?:health|medical|medicine|drug|medication|antibiotic|virus|bacteria|symptom|disease|injury|food safety|poison|carbon monoxide|dehydrat|fire|danger|dangerous|safe|safety|charger|battery|sleep|sunburn|allergy)\b/.test(s)) {
    return 'Safety & Health';
  }
  if (/\b(?:money|loan|credit|debit|apr|interest|bank|banking|mortgage|warranty|guarantee|consumer|store|price|cost|pay|salary|wage|job|work|employment|tax|refund|insurance|purchase|buy|scam|legitimate)\b/.test(s)) {
    return 'Money, Work & Consumer Questions';
  }
  if (/\b(?:parent|parents|teen|teenager|child|children|friend|friendship|dating|relationship|bully|bullied|cyberbully|private photo|private message|peer pressure|controlling)\b/.test(s)) {
    return 'Relationships, Parents & Teens';
  }
  if (/\b(?:should i|is it wrong|is it right|right or wrong|lie|lying|honest|honesty|promise|gossip|mistake|take credit|extra change|call in sick|ethical|ethics)\b/.test(s) ||
      /moral|qualified-moral|wrongdoing/.test(r + ' ' + classification)) return 'Everyday Decisions';
  return 'Facts, Science & History';
}

function visibleResultFromContracts(contracts, body) {
  if (!contracts.length) return String(body || '');
  return contracts.map(function (contract, index) {
    const rows = [];
    if (contracts.length > 1) rows.push('Result ' + (index + 1));
    const answer = clean(contract.answer || contract.analysisResult || contract.status || contract.summary || '');
    const explanation = clean(contract.explanation || contract.why || '');
    const additional = contract.additionalInformation || contract.supportingInformation || contract.details || '';
    const source = clean(contract.source || contract.sourceBasis || '');
    const sourceUrl = clean(contract.sourceUrl || contract.primarySourceUrl || '');
    if (answer) rows.push('Answer: ' + answer);
    if (explanation) rows.push('Explanation: ' + explanation);
    if (Array.isArray(additional)) {
      additional.forEach(function (item) { if (clean(item)) rows.push(clean(item)); });
    } else if (clean(additional)) {
      rows.push('Additional Information: ' + clean(additional));
    }
    if (source) rows.push('Source: ' + source);
    if (sourceUrl) rows.push('Source link: ' + sourceUrl);
    return rows.join('\n');
  }).join('\n\n');
}

function walkCountWebSearchCalls(node, seen) {
  if (!node || typeof node !== 'object') return 0;
  const visited = seen || new Set();
  if (visited.has(node)) return 0;
  visited.add(node);
  if (Array.isArray(node)) return node.reduce(function (total, item) { return total + walkCountWebSearchCalls(item, visited); }, 0);
  let count = clean(node.type).toLowerCase() === 'web_search_call' ? 1 : 0;
  Object.keys(node).forEach(function (key) {
    const value = node[key];
    if (value && typeof value === 'object') count += walkCountWebSearchCalls(value, visited);
  });
  return count;
}

function modelPricing(model, env) {
  const normalized = clean(model).toLowerCase();
  const configuredInput = nonNegativeNumber(env.AIV_OPENAI_INPUT_USD_PER_MILLION, null);
  const configuredCached = nonNegativeNumber(env.AIV_OPENAI_CACHED_INPUT_USD_PER_MILLION, null);
  const configuredOutput = nonNegativeNumber(env.AIV_OPENAI_OUTPUT_USD_PER_MILLION, null);
  if (configuredInput != null && configuredOutput != null) {
    return { input: configuredInput, cached: configuredCached == null ? configuredInput : configuredCached, output: configuredOutput, source: 'environment' };
  }
  if (/^gpt-5\.4-mini(?:-|$)/.test(normalized)) return { input: 0.75, cached: 0.075, output: 4.50, source: 'built-in-current-rate' };
  if (/^gpt-4o-mini(?:-|$)/.test(normalized)) return { input: 0.15, cached: 0.075, output: 0.60, source: 'built-in-rate' };
  if (/^gpt-4\.1-mini(?:-|$)/.test(normalized)) return { input: 0.40, cached: 0.10, output: 1.60, source: 'built-in-rate' };
  return null;
}

function parseUsage(json) {
  const usage = json && json.usage && typeof json.usage === 'object' ? json.usage : {};
  const inputDetails = usage.input_tokens_details && typeof usage.input_tokens_details === 'object' ? usage.input_tokens_details : {};
  return {
    inputTokens: Math.max(0, Math.round(finiteNumber(usage.input_tokens, 0))),
    cachedInputTokens: Math.max(0, Math.round(finiteNumber(inputDetails.cached_tokens, 0))),
    outputTokens: Math.max(0, Math.round(finiteNumber(usage.output_tokens, 0))),
    totalTokens: Math.max(0, Math.round(finiteNumber(usage.total_tokens, 0)))
  };
}

function estimateOpenAICost(model, usage, webSearchCalls, env) {
  const pricing = modelPricing(model, env);
  const webSearchRate = nonNegativeNumber(env.AIV_OPENAI_WEB_SEARCH_USD_PER_CALL, 0.01);
  if (!pricing) {
    return {
      estimatedCostUsd: webSearchCalls > 0 ? roundMoney(webSearchCalls * webSearchRate) : null,
      costKnown: webSearchCalls > 0,
      pricingSource: webSearchCalls > 0 ? 'web-search-rate-only' : 'unpriced-model'
    };
  }
  const cached = Math.min(usage.inputTokens, usage.cachedInputTokens);
  const uncached = Math.max(0, usage.inputTokens - cached);
  const tokenCost = uncached / 1000000 * pricing.input + cached / 1000000 * pricing.cached + usage.outputTokens / 1000000 * pricing.output;
  return {
    estimatedCostUsd: roundMoney(tokenCost + webSearchCalls * webSearchRate),
    costKnown: true,
    pricingSource: pricing.source
  };
}

function parseOperationCount(value, fallback) {
  const match = String(value == null ? '' : value).match(/-?\d+(?:\.\d+)?/);
  const number = match ? Number(match[0]) : Number(fallback);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

function normalizeProviderOperation(operation, env) {
  const source = operation && typeof operation === 'object' ? operation : {};
  const provider = clean(source.provider || 'unknown').toLowerCase();
  const actualRequest = source.actualRequest === true || source.attempted === true;
  let requestCount = Math.max(0, finiteNumber(source.requestCount, actualRequest ? 1 : 0));
  let operations = Math.max(0, finiteNumber(source.operations, requestCount));
  let estimatedCostUsd = source.estimatedCostUsd == null ? null : roundMoney(source.estimatedCostUsd);
  let costKnown = source.costKnown === true || estimatedCostUsd != null;
  let pricingSource = clean(source.pricingSource || '');

  if (provider === 'hive') {
    operations = parseOperationCount(source.operations || source.charge, actualRequest ? 1 : 0);
    const rate = nonNegativeNumber(env.AIV_HIVE_USD_PER_OPERATION, null);
    if (rate != null) {
      estimatedCostUsd = roundMoney(operations * rate);
      costKnown = true;
      pricingSource = 'environment';
    }
  } else if (provider === 'sightengine') {
    operations = parseOperationCount(source.operations || source.charge, actualRequest ? 1 : 0);
    const rate = nonNegativeNumber(env.AIV_SIGHTENGINE_USD_PER_OPERATION, null);
    if (rate != null) {
      estimatedCostUsd = roundMoney(operations * rate);
      costKnown = true;
      pricingSource = 'environment';
    }
  } else if (provider === 'supadata') {
    operations = Math.max(1, parseOperationCount(source.operations || source.billableRequests, requestCount || 1));
    const rate = nonNegativeNumber(env.AIV_SUPADATA_USD_PER_REQUEST, null);
    if (rate != null) {
      estimatedCostUsd = roundMoney(operations * rate);
      costKnown = true;
      pricingSource = 'environment';
    }
  }

  return {
    provider: provider,
    operation: clean(source.operation || 'request'),
    actualRequest: actualRequest,
    requestCount: requestCount,
    operations: operations,
    status: clean(source.status || ''),
    model: clean(source.model || ''),
    taskId: clean(source.taskId || '').slice(0, 180),
    inputTokens: Math.max(0, Math.round(finiteNumber(source.inputTokens, 0))),
    cachedInputTokens: Math.max(0, Math.round(finiteNumber(source.cachedInputTokens, 0))),
    outputTokens: Math.max(0, Math.round(finiteNumber(source.outputTokens, 0))),
    totalTokens: Math.max(0, Math.round(finiteNumber(source.totalTokens,
      finiteNumber(source.inputTokens, 0) + finiteNumber(source.outputTokens, 0)))),
    webSearchCalls: Math.max(0, Math.round(finiteNumber(source.webSearchCalls, 0))),
    estimatedCostUsd: estimatedCostUsd,
    costKnown: costKnown,
    pricingSource: pricingSource,
    error: clean(source.error || '').slice(0, 500),
    cacheDisposition: clean(source.cacheDisposition || '')
  };
}

function defaultReview() {
  return {
    reviewed: false,
    humanVerdict: '',
    issueCategory: '',
    automaticFlagMatched: null,
    notes: '',
    repairVersion: '',
    retestResult: '',
    updatedAt: ''
  };
}

function normalizeReview(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    reviewed: source.reviewed === true,
    humanVerdict: HUMAN_VERDICTS.includes(clean(source.humanVerdict)) ? clean(source.humanVerdict) : '',
    issueCategory: ISSUE_CATEGORIES.includes(clean(source.issueCategory)) ? clean(source.issueCategory) : clean(source.issueCategory).slice(0, 100),
    automaticFlagMatched: source.automaticFlagMatched === true ? true : (source.automaticFlagMatched === false ? false : null),
    notes: text(source.notes).slice(0, 10000),
    repairVersion: clean(source.repairVersion).slice(0, 120),
    retestResult: RETEST_RESULTS.includes(clean(source.retestResult)) ? clean(source.retestResult) : clean(source.retestResult).slice(0, 80),
    updatedAt: safeIso(source.updatedAt)
  };
}

function normalizeTesterFeedback(value) {
  const source = value && typeof value === 'object' ? value : {};
  const rating = FEEDBACK_RATINGS.includes(clean(source.rating)) ? clean(source.rating) : '';
  function trackedBoolean(field) {
    return source[field] === true ? true : (source[field] === false ? false : null);
  }
  return {
    rating: rating,
    comment: text(source.comment || '').slice(0, 4000),
    submittedAt: safeIso(source.submittedAt),
    additionalInformationAvailable: trackedBoolean('additionalInformationAvailable'),
    additionalInformationOpenedBeforeRating: trackedBoolean('additionalInformationOpenedBeforeRating'),
    additionalInformationOpenedBeforeSave: trackedBoolean('additionalInformationOpenedBeforeSave'),
    additionalInformationReviewPrompted: trackedBoolean('additionalInformationReviewPrompted')
  };
}

function normalizeOverallFeedback(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    feedbackId: clean(source.feedbackId) || eventId(),
    testerId: clean(source.testerId),
    testerName: clean(source.testerName || 'Tester').slice(0, 120),
    feedback: text(source.feedback || '').slice(0, 10000),
    submittedAt: safeIso(source.submittedAt) || new Date().toISOString(),
    roundId: clean(source.roundId || 'all'),
    roundLabel: clean(source.roundLabel || '').slice(0, 120)
  };
}

function normalizeEvent(event, backendVersion) {
  const source = event && typeof event === 'object' ? event : {};
  const inputExact = source.inputExact != null ? text(source.inputExact) : text(source.inputPreview || '');
  const resultTextExact = source.resultTextExact != null ? text(source.resultTextExact) : text(source.userVisibleResultExact || source.answerPreview || '');
  const normalized = normalizeDuplicateText(inputExact);
  const quality = uniqueFlags(source.qualityFlags);
  const providerUsage = (Array.isArray(source.providerUsage) ? source.providerUsage : []).map(function (item) { return normalizeProviderOperation(item, process.env); });
  const reviewRequired = source.reviewRequired === true || !!source.failureCategory || quality.length > 0;
  return Object.assign({}, source, {
    eventId: clean(source.eventId) || eventId(),
    timestamp: safeIso(source.timestamp) || new Date().toISOString(),
    backendVersion: clean(source.backendVersion) || backendVersion,
    frontendVersion: clean(source.frontendVersion || ''),
    inputExact: inputExact,
    inputNormalized: normalized,
    inputHash: clean(source.inputHash) || hash(normalized),
    resultTextExact: resultTextExact,
    userVisibleResultExact: text(source.userVisibleResultExact || resultTextExact),
    frontendVisibleResultExact: text(source.frontendVisibleResultExact || ''),
    qualityFlags: quality,
    reviewRequired: reviewRequired,
    automaticFlag: source.automaticFlag === true || reviewRequired,
    userFlag: source.userFlag && typeof source.userFlag === 'object' ? {
      flagged: source.userFlag.flagged === true,
      reason: REVIEW_REASONS.includes(clean(source.userFlag.reason)) ? clean(source.userFlag.reason) : '',
      otherText: text(source.userFlag.otherText || '').slice(0, 4000),
      flaggedAt: safeIso(source.userFlag.flaggedAt),
      fromFeedback: source.userFlag.fromFeedback === true
    } : { flagged: false, reason: '', otherText: '', flaggedAt: '', fromFeedback: false },
    testerFeedback: normalizeTesterFeedback(source.testerFeedback),
    review: normalizeReview(source.review),
    providerUsage: providerUsage,
    duplicateType: clean(source.duplicateType || ''),
    duplicateOfEventId: clean(source.duplicateOfEventId || ''),
    duplicateSimilarity: finiteNumber(source.duplicateSimilarity, 0),
    qualifyingScan: source.qualifyingScan !== false
  });
}

const zoneFormats = new Map(); // one formatter per time zone: making one for every scan used hundreds of MB at 9,000 scans
function datePartsInZone(date, timezone) {
  if (!zoneFormats.has(timezone)) zoneFormats.set(timezone, new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric', month: '2-digit', day: '2-digit'
  }));
  const parts = zoneFormats.get(timezone).formatToParts(date);
  const map = {};
  parts.forEach(function (part) { if (part.type !== 'literal') map[part.type] = Number(part.value); });
  return { year: map.year, month: map.month, day: map.day };
}

function dateKey(parts) {
  return String(parts.year).padStart(4, '0') + '-' + String(parts.month).padStart(2, '0') + '-' + String(parts.day).padStart(2, '0');
}

function addMonths(parts, count) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1 + count, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: parts.day };
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function clampCycleDay(year, month, day) {
  return Math.min(Math.max(1, day), daysInMonth(year, month));
}

function billingCycle(now, timezone, cycleDay) {
  const current = datePartsInZone(now, timezone);
  let startMonth = { year: current.year, month: current.month, day: 1 };
  const currentStartDay = clampCycleDay(current.year, current.month, cycleDay);
  if (current.day < currentStartDay) startMonth = addMonths(startMonth, -1);
  const start = {
    year: startMonth.year,
    month: startMonth.month,
    day: clampCycleDay(startMonth.year, startMonth.month, cycleDay)
  };
  const nextMonth = addMonths({ year: start.year, month: start.month, day: 1 }, 1);
  const end = {
    year: nextMonth.year,
    month: nextMonth.month,
    day: clampCycleDay(nextMonth.year, nextMonth.month, cycleDay)
  };
  return { startDate: dateKey(start), endDateExclusive: dateKey(end) };
}

function providerTemplate(name) {
  return {
    provider: name,
    requests: 0,
    operations: 0,
    estimatedCostUsd: 0,
    unpricedOperations: 0,
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    webSearchCalls: 0
  };
}

function periodTotals(events, allEvents, allGroups) {
  const providers = {
    openai: providerTemplate('openai'),
    supadata: providerTemplate('supadata'),
    hive: providerTemplate('hive'),
    sightengine: providerTemplate('sightengine')
  };
  const activeTesters = new Set();
  let paidApiScans = 0;
  let currentInformationLookupScans = 0;
  let cacheHitScans = 0;
  let totalDurationMs = 0;
  const categoryCounts = {};
  const deviceCounts = {};
  const speedBandCounts = {};
  const scanPathCounts = {};
  const sourceTierCounts = {};
  let totalCost = 0;
  let unpricedOperations = 0;

  events.forEach(function (event) {
    if (event.testerId) activeTesters.add(event.testerId);
    if (event.paidApiUse) paidApiScans += 1;
    if (event.currentInformationLookup) currentInformationLookupScans += 1;
    if (clean(event.cacheStatus).toUpperCase() === 'HIT') cacheHitScans += 1;
    totalDurationMs += Math.max(0, finiteNumber(event.durationMs, 0));
    const releaseCategory = clean(event.releaseCategory || 'Unclassified') || 'Unclassified';
    const device = clean(event.deviceType || 'UNKNOWN') || 'UNKNOWN';
    const speed = clean(event.speedBand || r1SpeedBand(event.durationMs)) || 'UNKNOWN';
    const scanPath = clean(event.scanPath || 'UNSPECIFIED') || 'UNSPECIFIED';
    const tier = clean(event.sourceTier || 'UNSPECIFIED') || 'UNSPECIFIED';
    categoryCounts[releaseCategory] = (categoryCounts[releaseCategory] || 0) + 1;
    deviceCounts[device] = (deviceCounts[device] || 0) + 1;
    speedBandCounts[speed] = (speedBandCounts[speed] || 0) + 1;
    scanPathCounts[scanPath] = (scanPathCounts[scanPath] || 0) + 1;
    sourceTierCounts[tier] = (sourceTierCounts[tier] || 0) + 1;
    (Array.isArray(event.providerUsage) ? event.providerUsage : []).forEach(function (operation) {
      const provider = providers[operation.provider] || (providers[operation.provider] = providerTemplate(operation.provider));
      if (operation.actualRequest) provider.requests += Math.max(1, Number(operation.requestCount) || 1);
      provider.operations += Number(operation.operations) || 0;
      provider.inputTokens += Number(operation.inputTokens) || 0;
      provider.cachedInputTokens += Number(operation.cachedInputTokens) || 0;
      provider.outputTokens += Number(operation.outputTokens) || 0;
      provider.totalTokens += Number(operation.totalTokens) || 0;
      provider.webSearchCalls += Number(operation.webSearchCalls) || 0;
      if (operation.costKnown && operation.estimatedCostUsd != null) {
        provider.estimatedCostUsd += Number(operation.estimatedCostUsd) || 0;
        totalCost += Number(operation.estimatedCostUsd) || 0;
      } else if (operation.actualRequest) {
        provider.unpricedOperations += Number(operation.operations) || Math.max(1, Number(operation.requestCount) || 1);
        unpricedOperations += Number(operation.operations) || Math.max(1, Number(operation.requestCount) || 1);
      }
    });
  });

  Object.keys(providers).forEach(function (name) {
    providers[name].estimatedCostUsd = roundMoney(providers[name].estimatedCostUsd) || 0;
  });

  const qualifyingEvents = events.filter(function (event) { return !isNonQualifyingOutcome(event); });
  const periodEventIds = new Set(qualifyingEvents.map(function (event) { return event.eventId; }));
  const globalGroups = allGroups || groupReviewEvents((Array.isArray(allEvents) ? allEvents : events).filter(function (event) { return !isNonQualifyingOutcome(event); }), true);
  const qualifyingScans = globalGroups.filter(function (group) {
    return Array.isArray(group.reviewEventIds) && group.reviewEventIds.length && periodEventIds.has(group.reviewEventIds[0]);
  }).length;
  const periodGroups = allGroups && events === allEvents ? allGroups : groupReviewEvents(qualifyingEvents, true);
  const failuresReviewRequiredScans = periodGroups.filter(function (event) {
    return event.reviewRequired || event.userFlag && event.userFlag.flagged;
  }).length;

  return {
    scans: events.length,
    qualifyingScans: qualifyingScans,
    duplicateOrNearDuplicateScans: Math.max(0, qualifyingEvents.length - qualifyingScans),
    paidApiScans: paidApiScans,
    currentInformationLookupScans: currentInformationLookupScans,
    cacheHitScans: cacheHitScans,
    averageResponseTimeMs: events.length ? Math.round(totalDurationMs / events.length) : 0,
    releaseCategoryCounts: categoryCounts,
    deviceTypeCounts: deviceCounts,
    speedBandCounts: speedBandCounts,
    scanPathCounts: scanPathCounts,
    sourceTierCounts: sourceTierCounts,
    failuresOrReviewRequiredScans: failuresReviewRequiredScans,
    activeTesters: activeTesters.size,
    providers: providers,
    totalApiCostUsd: roundMoney(totalCost) || 0,
    averageCostPerScanUsd: events.length ? roundMoney(totalCost / events.length) || 0 : 0,
    unpricedOperations: unpricedOperations,
    costCoverageComplete: unpricedOperations === 0
  };
}

function createAnalyticsReviewFoundation(options) {
  const settings = options && typeof options === 'object' ? options : {};
  const env = settings.env && typeof settings.env === 'object' ? settings.env : process.env;
  const backendVersion = clean(settings.backendVersion);
  const backendDir = clean(settings.backendDir) || process.cwd();
  if (!backendVersion) throw new Error('Analytics review foundation requires the active backend version.');

  const storageDir = clean(env.AIV_ANALYTICS_STORAGE_DIR) || path.join(backendDir, 'data', 'analytics');
  const eventFile = path.join(storageDir, 'scan-events.jsonl');
  const overallFeedbackFile = path.join(storageDir, 'overall-feedback.jsonl');
  const reviewRoundFile = path.join(storageDir, 'review-round.json');
  const secretFile = path.join(storageDir, '.analytics-secret');
  const timezone = clean(env.AIV_ANALYTICS_TIMEZONE) || 'America/New_York';
  const billingCycleDay = Math.min(28, Math.max(1, Math.round(finiteNumber(env.AIV_ANALYTICS_BILLING_CYCLE_DAY, 1))));
  const memoryLimit = Math.max(100, Math.min(25000, Math.round(finiteNumber(env.AIV_ANALYTICS_MEMORY_LIMIT, 5000))));
  const retentionDays = Math.max(30, Math.min(3650, Math.round(finiteNumber(env.AIV_ANALYTICS_RETENTION_DAYS, 730))));
  let events = [];
  let recentScans = []; // the few fields a duplicate check needs, newest last
  let persistenceError = null;
  let persistenceFailures = 0;
  const overallFeedbacks = [];
  const FEEDBACK_ARCHIVE_CUTOFF = '2026-12-01';
  let reviewRounds = [];
  let currentReviewRound = { id: 'all', number: 0, label: 'All stored scans', startedAt: '' };
  const contextStorage = new AsyncLocalStorage();
  let hashSecret = '';
  let storageReady = false, storageLoaded = false, notesLoaded = false; // notes: overall feedback and test rounds
  let warningEmitted = false;
  const startedAt = new Date().toISOString();

  function warn(error) {
    if (warningEmitted) return;
    warningEmitted = true;
    console.warn('AIV analytics review storage warning: ' + clean(error && error.message || error));
  }



  function normalizeReviewRound(value, fallbackNumber) {
    const source = value && typeof value === 'object' ? value : {};
    const number = Math.max(0, Math.round(finiteNumber(source.number, fallbackNumber || 0)));
    return {
      id: clean(source.id) || (number > 0 ? ('legacy-round-' + number) : 'all'),
      number: number,
      label: clean(source.label) || (number > 0 ? ('Test Round ' + number) : 'All stored scans'),
      startedAt: safeIso(source.startedAt)
    };
  }

  function reviewRoundSort(left, right) {
    const leftNumber = Math.max(0, Math.round(finiteNumber(left && left.number, 0)));
    const rightNumber = Math.max(0, Math.round(finiteNumber(right && right.number, 0)));
    if (leftNumber !== rightNumber) return leftNumber - rightNumber;
    return timestampMilliseconds(left && left.startedAt) - timestampMilliseconds(right && right.startedAt);
  }

  function addOrReplaceReviewRound(round) {
    const normalized = normalizeReviewRound(round);
    const existingIndex = reviewRounds.findIndex(function (item) {
      return clean(item.id) === clean(normalized.id) || (normalized.number > 0 && Number(item.number) === Number(normalized.number));
    });
    if (existingIndex >= 0) reviewRounds[existingIndex] = normalized;
    else reviewRounds.push(normalized);
    reviewRounds.sort(reviewRoundSort);
    return normalized;
  }

  function ensureReviewRoundHistory() {
    const current = normalizeReviewRound(currentReviewRound);
    if (current.number > 0) {
      for (let number = 1; number < current.number; number += 1) {
        if (!reviewRounds.some(function (item) { return Number(item.number) === number; })) {
          addOrReplaceReviewRound({ id: 'legacy-round-' + number, number: number, label: 'Test Round ' + number, startedAt: '' });
        }
      }
    }
    overallFeedbacks.forEach(function (item) {
      const itemNumberMatch = clean(item.roundLabel).match(/(?:test\s*)?round\s*(\d+)/i);
      const itemNumber = itemNumberMatch ? Number(itemNumberMatch[1]) : 0;
      if (!clean(item.roundId) && !itemNumber) return;
      addOrReplaceReviewRound({
        id: clean(item.roundId) || ('legacy-round-' + itemNumber),
        number: itemNumber,
        label: clean(item.roundLabel) || (itemNumber ? ('Test Round ' + itemNumber) : 'Previous round'),
        startedAt: ''
      });
    });
    addOrReplaceReviewRound(current);
    currentReviewRound = reviewRounds.find(function (item) { return clean(item.id) === clean(current.id); }) || current;
  }

  function reviewRoundWindow(round) {
    const selected = normalizeReviewRound(round);
    if (!selected || clean(selected.id) === 'all') return { start: 0, end: Number.POSITIVE_INFINITY };
    const ordered = reviewRounds.slice().sort(reviewRoundSort);
    const index = ordered.findIndex(function (item) { return clean(item.id) === clean(selected.id); });
    const start = timestampMilliseconds(selected.startedAt);
    let end = Number.POSITIVE_INFINITY;
    for (let cursor = index + 1; cursor < ordered.length; cursor += 1) {
      const nextStart = timestampMilliseconds(ordered[cursor] && ordered[cursor].startedAt);
      if (nextStart > start) { end = nextStart; break; }
    }
    return { start: start, end: end };
  }

  function resolveReviewRound(roundId) {
    const requested = clean(roundId);
    if (requested === 'all') return { id: 'all', number: 0, label: 'All Test Rounds', startedAt: '' };
    if (requested && requested !== 'current') {
      const match = reviewRounds.find(function (item) { return clean(item.id) === requested; });
      if (match) return clone(match);
    }
    return clone(currentReviewRound);
  }

  function publicReviewRounds() {
    return reviewRounds.slice().sort(reviewRoundSort).map(function (item) { return clone(item); });
  }

  // All storage mutations are synchronous on this process's event loop. No pending
  // append can land on a replaced file or reintroduce an old event after a rewrite.
  function replaceStorageFile(file,contents) { writeFileSafely(file,function(put){put(contents);}); }
  function writeOverallFeedbacks() {
    if (!storageReady) return false;
    try {
      replaceStorageFile(overallFeedbackFile, overallFeedbacks.map(function (item) { return JSON.stringify(item); }).join('\n') + (overallFeedbacks.length ? '\n' : ''));
      return true;
    } catch (error) {
      warn(error);
      return false;
    }
  }

  function writeReviewRound() {
    if (!storageReady) return false;
    try {
      const payload = {
        currentRoundId: clean(currentReviewRound.id),
        rounds: publicReviewRounds()
      };
      replaceStorageFile(reviewRoundFile, JSON.stringify(payload, null, 2) + '\n');
      return true;
    } catch (error) {
      warn(error);
      return false;
    }
  }

  // T429: one synchronous owner. Disk is authoritative: one file per day (history-days.cjs, v5127).
  // The configured retention window filters reports only. Purging is separate maintenance.
  function storageFailure(operation,error,rollback) {
    storageReady=false; persistenceFailures+=1;
    persistenceError={operation,code:clean(error&&error.code)||'STORAGE_ERROR',at:new Date().toISOString(),rollback:rollback||'not_applicable'};
    warn(error);
  }
  function retained(rows) {
    const cutoff=Date.now()-retentionDays*86400000;
    return rows.filter(row=>Date.parse(row.timestamp)>=cutoff).map(row=>normalizeEvent(row,backendVersion));
  }
  // Reports need every scan, but not the raw backend text, which is most of an old record. 'full' keeps it. 'counts' also
  // swaps each answer for its fingerprint: the totals only ask whether two answers are the same.
  function loadAll(load) {
    const rows=[];
    for(const day of history.days())for(const row of retained(history.readDay(day))){
      if(load==='counts'){row.userVisibleResultExact=resultFingerprint(row);row.frontendVisibleResultExact='';}
      if(load!=='full'){row.resultTextExact='';row.resultContracts=[];}
      rows.push(row);
    }
    return rows;
  }
  // Puts the raw text back on the few scans that are being returned.
  function withRaw(rows) {
    const wanted=new Map();
    rows.forEach(row=>[row].concat(row.attempts||[]).forEach(e=>{if(!wanted.has(e.eventId))wanted.set(e.eventId,[]);wanted.get(e.eventId).push(e);}));
    for(const day of new Set([...wanted.keys()].map(id=>history.dayFor(id)).filter(Boolean)))for(const row of retained(history.readDay(day)))
      (wanted.get(row.eventId)||[]).forEach(e=>{e.resultTextExact=row.resultTextExact;e.resultContracts=row.resultContracts;});
    return rows;
  }
  function remember(event) {
    recentScans.push({eventId:event.eventId,testerId:event.testerId,inputExact:event.inputExact,inputHash:event.inputHash,mediaSha256:event.mediaSha256,mediaFilename:event.mediaFilename});
    if(recentScans.length>memoryLimit*1.2)recentScans=recentScans.slice(-memoryLimit);
  }
  // Once a day the full copy of the history is kept as a backup before it is refreshed. Old backups were never removed and
  // filled the live disk (found Dec 15, 2026), after which nothing could be saved. Only the newest copies are kept: at most BACKUPS_KEPT, and
  // fewer when they pass BACKUP_BYTES, but always the newest one. The daily files are never touched here.
  const RAW_DATA=clean(env.AIV_SCAN_RAW_DATA)==='1';
  const BACKUPS_KEPT=5, BACKUP_BYTES=150*1024*1024, BACKUP_DIR=path.join(storageDir,'verified-history-backups');
  // Only names this file itself writes: <history file>.<64 hex digits>.bak, newest first.
  function backupCopies(file) {
    if(!fs.existsSync(BACKUP_DIR))return [];
    const base=path.basename(file);
    return fs.readdirSync(BACKUP_DIR).filter(n=>n.startsWith(base+'.')&&/^[a-f0-9]{64}\.bak$/.test(n.slice(base.length+1))).map(n=>{const full=path.join(BACKUP_DIR,n),st=fs.lstatSync(full);return {full,digest:n.slice(base.length+1,-4),file:st.isFile(),size:st.size,at:st.mtimeMs};}).filter(x=>x.file).sort((a,b)=>b.at-a.at);
  }
  // A copy cut short by a full disk is not a backup: its content must match the digest in its name. A copy that cannot be
  // read right now is not proven bad, so a read error stops the cleanup instead of deleting anything.
  const complete=function(x){return shaFile(x.full)===x.digest;};
  function pruneBackups(file,room,onlyNewest) {
    let removed=0;
    try {
      const keep=onlyNewest?1:BACKUPS_KEPT-(room?1:0);let kept=0,total=0;
      for(const x of backupCopies(file)){
        if(kept<keep&&(kept===0||total+x.size<=BACKUP_BYTES)&&complete(x)){kept++;total+=x.size;continue;}
        fs.unlinkSync(x.full);removed++;
      }
    } catch(error) { warn(error); }
    return removed;
  }
  function verifiedBackup(file) {
    if(!fs.existsSync(file))return;
    // One copy a day is enough (Cary, Dec 15, 2026): copying the whole history after every scan filled the disk with few users.
    const newest=backupCopies(file).find(x=>{try{return complete(x);}catch(_e){return false;}});
    if(newest&&Date.now()-newest.at<86400000)return;
    pruneBackups(file,true);
    const digest=shaFile(file);
    fs.mkdirSync(BACKUP_DIR,{recursive:true});
    const backup=path.join(BACKUP_DIR,path.basename(file)+'.'+digest+'.bak'),temporary=backup+'.tmp';
    try{
      fs.copyFileSync(file,temporary);const fd=fs.openSync(temporary,'r+');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      if(shaFile(temporary)!==digest)throw new Error('History backup verification failed');
      fs.renameSync(temporary,backup);const now=new Date();fs.utimesSync(backup,now,now);
    }catch(error){try{fs.rmSync(temporary,{force:true});}catch(_e){}throw error;}
  }
  const history=createHistoryDays({storageDir:storageDir,historyFile:eventFile,backup:verifiedBackup,warn:warn});
  let saveError='',retryTimer=null;
  // Runs one save. No room: the older spare copies go first, then it is tried once more. A day that is not what was saved, or a save that
  // was cut off while its files were put in place: the days are made again from the history; only the first is then tried once more.
  function saving(work) {
    for(let tries=0;;tries+=1){
      try{work();saveError='';return;}
      catch(error){
        const full=!!error&&error.code==='ENOSPC'&&!error.undo;
        if(full&&!tries){pruneBackups(eventFile,false,true);continue;}
        if(!full)try{history.match();if(error&&error.stale&&!tries)continue;}catch(problem){storageLoaded=false;warn(problem);}
        saveError=clean(error&&error.code||error&&error.message);
        throw error;
      }
    }
  }
  // How many scans wait; null when that cannot be seen right now. Such a list never stops the server or ordinary saving.
  function waitingNow(){try{return history.waiting();}catch(error){warn(error);return null;}}
  // Scans that had to wait go into the history as soon as it can be saved again.
  function catchUp() {
    if(!storageReady)return;
    try{
      if(waitingNow())saving(function(){history.bringWaiting();});
      if(history.isBehind())saving(function(){history.save(new Map());});
    }catch(error){storageFailure('catch-up',error);}
  }
  const complete5126=function(waiting){return storageLoaded&&!history.isBehind()&&waiting===0&&history.trusted();}; // version 5126 would see everything
  function scheduleRetry() {
    if(retryTimer||waitingNow()===0&&!history.isBehind())return;
    retryTimer=setTimeout(function(){retryTimer=null;try{underLock(function(){recoverStorage();catchUp();});}catch(error){if(!error||!error.busy)warn(error);}scheduleRetry();},10000);
    if(retryTimer.unref)retryTimer.unref();
  }
  // One failed save used to stop all recording until a restart (Fred, Dec 15, 2026). The caller holds the lock;
  // recording resumes once a real write to the disk succeeds.
  function recoverStorage() {
    if(storageReady&&!history.trusted())try{history.match();}catch(error){storageLoaded=false;storageFailure('match',error);}
    if(storageReady)return;
    try{
      if(!storageLoaded){hashSecret='';initialize();return;}
      if(!history.trusted())history.match();
      fs.rmSync(eventFile+'.tmp',{force:true});pruneBackups(eventFile,false);
      const probe=path.join(storageDir,'.write-check'),bytes=Buffer.alloc(262144,97);
      try{const fd=fs.openSync(probe,'w',0o600);try{writeAll(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
        if(fs.readFileSync(probe).length!==bytes.length)throw new Error('Write check failed');}finally{try{fs.rmSync(probe,{force:true});}catch(_e){}}
      storageReady=true;persistenceError=null;
    }catch(error){warn(error);}
  }
  // Every operation here is synchronous and takes about a second at most. A lock two minutes old was left by a server that was stopped; one
  // that a running program on this machine still holds is given ten, in case the machine itself was paused.
  function clearStaleLock() {
    const file=path.join(storageDir,'.scan-history.lock');
    try{
      const age=Date.now()-fs.statSync(file).mtimeMs,[pid,host]=fs.readFileSync(file,'utf8').split(' ');
      let limit=120000;
      if(Number(pid)>0&&host===os.hostname()){
        // Left on this machine by a server that is no longer running, or by an earlier one that had this process's number: free at once.
        let gone=Number(pid)===process.pid&&!LOCKS_HELD.has(file);if(!gone)try{process.kill(Number(pid),0);}catch(error){gone=error.code==='ESRCH';}
        limit=gone?-Infinity:600000;
      }
      if(age>limit)fs.unlinkSync(file);
    }catch(_e){}
  }
  const LOCK_FILE=path.join(storageDir,'.scan-history.lock');
  function underLock(work) {
    // Lock protects read/merge/write across accidentally overlapping processes too.
    clearStaleLock();
    let lock;
    try{lock=fs.openSync(LOCK_FILE,'wx',0o600);}catch(error){if(error&&error.code==='EEXIST')error.busy=true;throw error;}
    LOCKS_HELD.add(LOCK_FILE);
    try{try{fs.writeSync(lock,process.pid+' '+os.hostname());}catch(_e){}
      // Dated so that both this version and 5126 (which waits until a lock is two minutes old) are free 15 seconds after a sudden stop.
      try{const t=new Date(Date.now()-105000);fs.futimesSync(lock,t,t);}catch(_e){}
      return work();
    }finally{LOCKS_HELD.delete(LOCK_FILE);try{try{fs.closeSync(lock);}catch(_e){}}finally{try{fs.unlinkSync(LOCK_FILE);}catch(error){storageFailure('unlock',error);}}}
  }
  let setAside=false;
  // load: what this operation needs in memory. 'none' for a new scan, 'days' for a change to known scans, 'counts', 'all' or 'full' for reports.
  function historyOperation(fn,name,load) {
    const mutating=load==='none'||load==='days';
    return function(...args) {
      const failureCount=persistenceFailures;
      try {
        return underLock(function(){
          recoverStorage();
          catchUp();
          if(load==='all'||load==='full'||load==='counts')events=loadAll(load);
          const result=fn(...args);
          if(mutating&&name!=='recordScanEvent'&&persistenceFailures!==failureCount)return {ok:false,status:503,error:'Scan history could not be saved.',persisted:false};
          return result;
        });
      } catch(error) {
        // Another server holds the history, or left its lock behind: nothing is broken. A new scan waits on the disk until it is free.
        const busy=!!(error&&error.busy);if(!busy)storageFailure(name,error);
        if(name==='recordScanEvent'){setAside=true;try{return fn(...args);}finally{setAside=false;}}
        return {ok:false,status:503,error:busy?'Scan history is busy. Please try again in a minute.':'Scan history unavailable.',persisted:false};
      } finally { events=[]; scheduleRetry(); }
    };
  }

  // Changes scans one day at a time: only the days that hold them are read and written.
  function changeScans(identifiers,change) {
    const changed=[];
    // Runs again from the start when a day first had to be made again.
    const work=function(){
      const byDay=new Map(),changes=new Map();changed.length=0;changed.refused=undefined;
      identifiers.forEach(function(id){const day=history.dayFor(id);if(day){if(!byDay.has(day))byDay.set(day,new Set());byDay.get(day).add(id);}});
      for(const [day,ids] of byDay){
        let touched=false;
        const rows=history.readDay(day).map(function(row){
          if(!ids.has(row.eventId)||!retained([row]).length)return row;
          const event=normalizeEvent(row,backendVersion),refused=change(event);
          if(refused){changed.refused=refused;return row;}
          touched=true;changed.push(event);return Object.assign({},row,event);
        });
        if(touched)changes.set(day,rows);
      }
      if(!changes.size)return;
      if(!storageReady)throw new Error('Storage unavailable');
      history.save(changes); // all chosen scans are changed in one save, or none
    };
    try{saving(work);}catch(error){storageFailure('rewrite',error);}
    return changed;
  }

  function appendEvent(event) {
    if (storageReady && !setAside) {
      try { saving(function(){history.add([event]);}); remember(event); return true; } catch(error) { storageFailure('append',error); }
    }
    // It cannot be saved right now, for whatever reason: it waits on the disk and is brought in later.
    try { history.wait(event); remember(event); return true; } catch(error) { storageFailure('wait',error); return false; }
  }

  function readSecret(onlyExisting) {
    const configuredSecret = clean(env.AIV_ANALYTICS_HASH_SECRET || '');
    if (configuredSecret) hashSecret = configuredSecret;
    else if (statOf(secretFile)) hashSecret = clean(fs.readFileSync(secretFile, 'utf8'));
    if (!hashSecret && !onlyExisting) {
      hashSecret = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretFile, hashSecret, { encoding: 'utf8', mode: 0o600 });
    }
  }

  // The caller holds the lock.
  function initialize() {
    try {
      fs.mkdirSync(storageDir, { recursive: true });
      // The old single file is checked and brought into daily files first. Old copies are removed only when it is sound.
      // When there is no room for the daily files, the spare copies go first and it is tried once more.
      recentScans=[];
      try{history.open(remember);}catch(error){if(!error||error.code!=='ENOSPC')throw error;pruneBackups(eventFile,false,true);recentScans=[];history.open(remember);}
      pruneBackups(eventFile,false);
      readSecret();
      // Both files are read before anything in memory is replaced. A file that cannot be read stops here, so it is never written over.
      const feedbackText = statOf(overallFeedbackFile) ? String(fs.readFileSync(overallFeedbackFile, 'utf8')) : '';
      const roundText = statOf(reviewRoundFile) ? String(fs.readFileSync(reviewRoundFile, 'utf8')) : '';
      overallFeedbacks.length = 0;
      feedbackText.split(/\r?\n/).forEach(function (line) {
        if (!line.trim()) return;
        try { overallFeedbacks.push(normalizeOverallFeedback(JSON.parse(line))); } catch (_error) {}
      });
      if (roundText) {
        try {
          const storedRoundState = JSON.parse(roundText);
          if (storedRoundState && typeof storedRoundState === 'object' && Array.isArray(storedRoundState.rounds)) {
            reviewRounds = storedRoundState.rounds.map(function (item, index) { return normalizeReviewRound(item, index + 1); });
            const currentRoundId = clean(storedRoundState.currentRoundId);
            currentReviewRound = reviewRounds.find(function (item) { return clean(item.id) === currentRoundId; }) || reviewRounds[reviewRounds.length - 1] || currentReviewRound;
          } else if (storedRoundState && typeof storedRoundState === 'object') {
            currentReviewRound = normalizeReviewRound(storedRoundState);
            reviewRounds = [clone(currentReviewRound)];
          }
        } catch (_error) {}
      }
      notesLoaded = true;
      ensureReviewRoundHistory();
      dedupeOverallFeedbacks();
      storageReady = true; storageLoaded = true; persistenceError = null;
      catchUp();
    } catch (error) {
      try { readSecret(true); } catch (_e) {}
      hashSecret = hashSecret || crypto.randomBytes(32).toString('hex');
      storageFailure('initialize',error);
    }
  }

  function activeContext() {
    return contextStorage.getStore() || null;
  }

  function runScan(context, work) {
    const source = context && typeof context === 'object' ? context : {};
    const store = {
      startedAt: Date.now(),
      frontendVersion: clean(source.frontendVersion || ''),
      testerId: clean(source.testerId || ''),
      testerName: clean(source.testerName || ''),
      providerUsage: [],
      requestKind: clean(source.requestKind || 'scan')
    };
    return contextStorage.run(store, work);
  }

  function recordProviderOperation(operation) {
    const store = activeContext();
    if (!store) return null;
    const normalized = normalizeProviderOperation(operation, env);
    store.providerUsage.push(normalized);
    return normalized;
  }

  function recordProviderOperations(operations) {
    (Array.isArray(operations) ? operations : []).forEach(recordProviderOperation);
  }

  function recordOpenAIResponse(payload, response, metadata) {
    const meta = metadata && typeof metadata === 'object' ? metadata : {};
    const result = response && typeof response === 'object' ? response : {};
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const model = clean(payload && payload.model || json.model || '');
    const usage = parseUsage(json);
    const webSearchCalls = walkCountWebSearchCalls(json);
    const estimate = estimateOpenAICost(model, usage, webSearchCalls, env);
    return recordProviderOperation({
      provider: 'openai',
      operation: 'responses',
      actualRequest: meta.actualRequest !== false,
      requestCount: meta.actualRequest === false ? 0 : 1,
      operations: meta.actualRequest === false ? 0 : 1,
      status: result.ok ? 'COMPLETED' : (clean(result.errorType || result.statusCode || 'FAILED')),
      model: model,
      inputTokens: usage.inputTokens,
      cachedInputTokens: usage.cachedInputTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      webSearchCalls: webSearchCalls,
      estimatedCostUsd: meta.actualRequest === false ? 0 : estimate.estimatedCostUsd,
      costKnown: meta.actualRequest === false ? true : estimate.costKnown,
      pricingSource: meta.actualRequest === false ? 'no-provider-request' : estimate.pricingSource,
      error: result.ok ? '' : clean(result.errorType || ''),
      cacheDisposition: clean(meta.cacheDisposition || '')
    });
  }

  function recordOpenAICache(payload, cacheDisposition) {
    return recordProviderOperation({
      provider: 'openai',
      operation: 'responses',
      actualRequest: false,
      requestCount: 0,
      operations: 0,
      status: 'REUSED',
      model: clean(payload && payload.model || ''),
      estimatedCostUsd: 0,
      costKnown: true,
      pricingSource: 'no-provider-request',
      cacheDisposition: clean(cacheDisposition || 'cache-hit')
    });
  }

  function recordExternalProviderRequest(provider, details) {
    const data = details && typeof details === 'object' ? details : {};
    return recordProviderOperation({
      provider: provider,
      operation: clean(data.operation || 'request'),
      actualRequest: true,
      requestCount: 1,
      operations: data.operations || data.billableRequests || 1,
      status: clean(data.status || ''),
      taskId: clean(data.taskId || ''),
      error: clean(data.error || '')
    });
  }

  function visitorId(req) {
    const forwarded = clean(req && req.headers && req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || clean(req && req.headers && req.headers['cf-connecting-ip'] || '') || clean(req && req.socket && req.socket.remoteAddress || '');
    const agent = clean(req && req.headers && req.headers['user-agent'] || '');
    if (!ip && !agent) return '';
    const month = new Date().toISOString().slice(0, 7);
    return crypto.createHmac('sha256', hashSecret).update(month + '|' + ip + '|' + agent).digest('hex').slice(0, 18);
  }

  function findDuplicate(inputExact, testerId, mediaSha256, mediaFilename) {
    const normalized = normalizeDuplicateText(inputExact);
    const inputHash = hash(normalized);
    const mediaEvent = /^AI media detection scan:/i.test(clean(inputExact || '')) || !!clean(mediaSha256 || mediaFilename || '');
    const mediaShaKey = clean(mediaSha256 || '').toLocaleLowerCase('en-US');
    const legacyMediaKey = legacyMediaFilenameGroupKey({ mediaFilename: mediaFilename, inputExact: inputExact });
    const candidates = recentScans.slice().reverse().filter(function (event) {
      return !testerId || event.testerId === testerId;
    }).slice(0, 400);
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      if (mediaShaKey && clean(candidate.mediaSha256 || '').toLocaleLowerCase('en-US') === mediaShaKey) {
        return { type: 'EXACT_MEDIA', eventId: candidate.eventId, similarity: 1 };
      }
      if (legacyMediaKey && legacyMediaFilenameGroupKey(candidate) === legacyMediaKey) {
        return { type: 'EXACT_MEDIA_LEGACY_NAME', eventId: candidate.eventId, similarity: 1 };
      }
      if (!mediaEvent && normalized && inputHash === candidate.inputHash) {
        return { type: 'EXACT_INPUT', eventId: candidate.eventId, similarity: 1 };
      }
    }
    if (mediaEvent || normalized.length < 12) return null;
    let best = null;
    const shape = textShape(normalized);
    candidates.forEach(function (candidate) {
      if (!candidate.inputExact || isMediaReviewEvent(candidate)) return;
      const score = shapeScore(shape, textShape(candidate.inputExact));
      if (score >= 0.82 && (!best || score > best.similarity)) best = { type: 'NEAR_DUPLICATE', eventId: candidate.eventId, similarity: score };
    });
    return best;
  }

  function recordScanEvent(details) {
    try {
      const data = details && typeof details === 'object' ? details : {};
      const store = activeContext() || { providerUsage: [] };
      const body = text(data.body || '');
      const contracts = Array.isArray(data.contracts) ? data.contracts : parseContracts(body);
      const primary = contracts[0] || (data.contract && typeof data.contract === 'object' ? data.contract : {});
      const resultOutcome = outcome(body, contracts.length ? contracts : (primary && Object.keys(primary).length ? [primary] : []), data.errorType, data.aborted);
      const route = clean(primary.route || headerRoute(body) || data.route || '');
      const directAnswer = clean(primary.answer || primary.summary || primary.why || data.answer || '');
      const flags = resultOutcome.outcome === 'ANSWERED' ? qualityFlags(data.input, primary, directAnswer) : [];
      const reviewRequired = !!resultOutcome.failureCategory || flags.length > 0;
      const duplicate = findDuplicate(data.input, clean(data.testerId || store.testerId), clean(data.mediaSha256 || ''), clean(data.mediaFilename || ''));
      // Dec 19: a caller may hand over its own paid steps (Check a Video keeps its own cost list).
      const providerUsage = (Array.isArray(store.providerUsage) ? store.providerUsage : []).concat(Array.isArray(data.providerUsage) ? data.providerUsage : []).map(function (item) { return normalizeProviderOperation(item, env); });
      const paidApiUse = providerUsage.some(function (item) { return item.actualRequest && ['openai', 'supadata', 'hive', 'sightengine'].includes(item.provider); });
      const currentInformationLookup = providerUsage.some(function (item) { return item.webSearchCalls > 0; }) || /live|web-search|openai-web|current/i.test(route) || sourceTier(primary, route) === 'CURRENT_INFORMATION_LOOKUP';
      const source = clean(primary.source || primary.sourceBasis || data.source || '');
      const sourceUrl = clean(primary.sourceUrl || primary.primarySourceUrl || data.sourceUrl || '');
      const timestamp = new Date().toISOString();
      const inputExact = text(data.input || '');
      const normalizedInput = normalizeDuplicateText(inputExact);
      const keepRaw = resultOutcome.outcome !== 'ANSWERED' || flags.length > 0 || reviewRequired;
      const event = normalizeEvent({
        eventId: eventId(),
        timestamp: timestamp,
        backendVersion: backendVersion,
        frontendVersion: clean(data.frontendVersion || store.frontendVersion || ''),
        requestId: clean(data.requestId || data.req && data.req.headers && data.req.headers['rndr-id'] || '').slice(0, 100),
        anonymousVisitorId: /^guest_[a-f0-9]{32}$/.test(clean(data.testerId || store.testerId || '')) ? clean(data.testerId || store.testerId) : visitorId(data.req),
        testerId: clean(data.testerId || store.testerId || '').slice(0, 64),
        testerName: clean(data.testerName || store.testerName || '').slice(0, 80),
        inputType: inputType(inputExact, data.inputType),
        inputExact: inputExact,
        inputNormalized: normalizedInput,
        inputHash: hash(normalizedInput),
        inputCharacters: inputExact.length,
        inputWords: clean(inputExact).split(/\s+/).filter(Boolean).length,
        mediaSha256: clean(data.mediaSha256 || ''),
        mediaFilename: safeFilenameText(data.mediaFilename || ''),
        // Raw data is off (Cary, Dec 15, 2026): it was 89% of every record. A failed question is rerun on a computer where
        // AIV_SCAN_RAW_DATA=1 saves it. A short result summary says what happened and why.
        // A scan that did not end in a normal answer keeps its full backend text, because an intermittent error may never
        // happen again (Cary, Dec 15, 2026).
        rawDataSaved: RAW_DATA || keepRaw,
        resultTextExact: RAW_DATA || keepRaw ? body : '',
        resultSummary: contracts.slice(0,6).map(function (k) { return { status: clean(k.status || k.analysisResult).slice(0, 60), route: clean(k.route).slice(0, 160), source: clean(k.source).slice(0, 160), contractValidated: k.contractValidated !== false, validationErrors: (Array.isArray(k.validationErrors) ? k.validationErrors : []).slice(0, 8).map(function (x) { return clean(x).slice(0, 80); }) }; }),
        userVisibleResultExact: text(data.userVisibleResultExact || visibleResultFromContracts(contracts.length ? contracts : (primary && Object.keys(primary).length ? [primary] : []), body)),
        frontendVisibleResultExact: '',
        publicationStatus: data.publicationStatus || (/final_contract_validation_failed/.test(clean(data.errorType))?'WITHHELD_VALIDATION_FAILURE':data.errorType?'WITHHELD_ERROR':clean(data.frontendVersion||store.frontendVersion)==='check-video-internal'?'INTERNAL_RESULT_ONLY':'RESULT_PREPARED'),
        resultContracts: !RAW_DATA ? [] : clone(contracts.length ? contracts : (primary && Object.keys(primary).length ? [primary] : [])),
        outcome: reviewRequired && resultOutcome.outcome === 'ANSWERED' ? 'ANSWERED_REVIEW_REQUIRED' : resultOutcome.outcome,
        failureCategory: flags[0] || resultOutcome.failureCategory || '',
        reviewRequired: reviewRequired,
        automaticFlag: reviewRequired,
        qualityFlags: flags,
        durationMs: Math.max(0, Math.round(finiteNumber(data.durationMs, Date.now() - (store.startedAt || Date.now())))),
        speedBand: r1SpeedBand(data.durationMs == null ? Date.now() - (store.startedAt || Date.now()) : data.durationMs),
        releaseCategory: r1ReleaseCategory(inputExact, primary, route, data.requestKind || store.requestKind),
        deviceType: r1DeviceType(data.req),
        scanPath: clean(data.scanPath || '').slice(0, 80) || 'UNSPECIFIED',
        cacheStatus: clean(data.cacheStatus || '').toUpperCase().slice(0, 20) || 'MISS',
        requestKind: clean(data.requestKind || store.requestKind || 'scan').slice(0, 40),
        // V5128 (Cary, Dec 16, 2026): our own devices and tests say so with every scan, so visitors' scans can be found. This is a
        // label for Scan Review only; it grants nothing. Older scans have no such field and are never called a visitor's.
        ours: !!(data.req && data.req.aivOurs === true),
        route: route,
        classification: clean(primary.classification || data.classification || '').slice(0, 240),
        analysisResult: clean(primary.analysisResult || primary.status || data.analysisResult || '').slice(0, 240),
        answerExact: directAnswer,
        source: source,
        sourceUrl: sourceUrl,
        sourceUrlHost: domainFromUrl(sourceUrl),
        sourceTier: sourceTier(primary, route),
        contractCount: contracts.length || (primary && Object.keys(primary).length ? 1 : 0),
        contractValidated: primary.contractValidated !== false,
        providerUsage: providerUsage,
        paidApiUse: paidApiUse,
        currentInformationLookup: currentInformationLookup,
        clientTimezone: clean(data.clientTimezone || '').slice(0, 100),
        clientDate: clean(data.clientDate || '').slice(0, 40),
        duplicateType: duplicate ? duplicate.type : '',
        duplicateOfEventId: duplicate ? duplicate.eventId : '',
        duplicateSimilarity: duplicate ? roundMoney(duplicate.similarity) : 0,
        qualifyingScan: !duplicate && !['CLARIFICATION_REQUIRED', 'INVALID_INPUT', 'INVALID_REQUEST'].includes(resultOutcome.outcome),
        userFlag: { flagged: false, reason: '', otherText: '', flaggedAt: '', fromFeedback: false },
        testerFeedback: normalizeTesterFeedback(null),
        review: defaultReview()
      }, backendVersion);

      if (!appendEvent(event)) return null;
      return clone(event);
    } catch (error) {
      warn(error);
      return null;
    }
  }

  function findEvent(eventIdentifier) {
    const identifier = clean(eventIdentifier);
    const day = history.dayFor(identifier);
    return day ? retained(history.readDay(day)).find(function (event) { return event.eventId === identifier; }) || null : null;
  }

  const NOT_FOUND = { ok: false, status: 404, error: 'Scan record not found.' };
  const FORBIDDEN = { ok: false, status: 403, error: 'Forbidden' };
  function changeOne(eventIdentifier, change, reply) {
    const changed = changeScans([clean(eventIdentifier)], change);
    if (changed.refused) return changed.refused;
    return changed.length ? reply(changed[0]) : Object.assign({}, NOT_FOUND);
  }

  function updateVisibleResult(details) {
    const data = details && typeof details === 'object' ? details : {};
    return changeOne(data.eventId, function (event) {
      if (data.captureAuthorized!==true && (!data.testerId || event.testerId !== data.testerId)) return Object.assign({}, FORBIDDEN);
      if(!require('./screen-capture.cjs').validText(data.visibleResult))return {ok:false,status:400,error:'Screen text is missing or too long.'};
      event.frontendVisibleResultExact = data.visibleResult;
      event.frontendCaptureAt=new Date().toISOString();
      if (clean(data.frontendVersion)) event.frontendVersion = clean(data.frontendVersion).slice(0, 100);
    }, function (event) { return { ok: true, eventId: event.eventId }; });
  }

  function flagEvent(details) {
    const data = details && typeof details === 'object' ? details : {};
    const reason = clean(data.reason);
    const otherText = text(data.otherText || '').slice(0, 1000);
    return changeOne(data.eventId, function (event) {
      if (!data.testerId || event.testerId !== data.testerId) return Object.assign({}, FORBIDDEN);
      if (data.flagged === false) { event.userFlag = { flagged: false, reason: '', otherText: '', flaggedAt: '' }; return; }
      if (reason && !REVIEW_REASONS.includes(reason)) return { ok: false, status: 400, error: 'Choose a valid review reason.' };
      event.userFlag = { flagged: true, reason: reason, otherText: reason === 'Other' ? otherText : '', flaggedAt: new Date().toISOString() };
    }, function (event) {
      return event.userFlag.flagged ? { ok: true, eventId: event.eventId, flagged: true, reason: reason, otherText: event.userFlag.otherText } : { ok: true, eventId: event.eventId, flagged: false };
    });
  }

  function feedbackEvent(details) {
    const data = details && typeof details === 'object' ? details : {};
    const rating = clean(data.rating);
    const comment = text(data.comment || '').slice(0, 4000);
    return changeOne(data.eventId, function (event) {
      if (!data.testerId || event.testerId !== data.testerId) return Object.assign({}, FORBIDDEN);
      if (data.clear === true) {
        event.testerFeedback = normalizeTesterFeedback(null);
        if (event.userFlag && event.userFlag.fromFeedback === true) event.userFlag = { flagged: false, reason: '', otherText: '', flaggedAt: '', fromFeedback: false };
        return;
      }
      if (!FEEDBACK_RATINGS.includes(rating)) return { ok: false, status: 400, error: 'Choose Acceptable, Needs Improvement, or Incorrect.' };
      const submittedAt = new Date().toISOString();
      // normalizeTesterFeedback keeps only true or false for the four tracked answers; anything else becomes null.
      event.testerFeedback = normalizeTesterFeedback(Object.assign({}, data, { rating: rating, comment: comment, submittedAt: submittedAt }));
      event.userFlag = rating === 'Acceptable'
        ? { flagged: false, reason: '', otherText: '', flaggedAt: '', fromFeedback: false }
        : { flagged: true, reason: rating, otherText: comment, flaggedAt: submittedAt, fromFeedback: true };
    }, function (event) {
      const reply = { ok: true, eventId: event.eventId, feedback: clone(event.testerFeedback), flagged: !!(event.userFlag && event.userFlag.flagged) };
      return data.clear === true ? Object.assign(reply, { cleared: true }) : reply;
    });
  }


  function feedbackBelongsToRound(item, round) {
    const selected = round && typeof round === 'object' ? round : resolveReviewRound(round);
    if (!selected) return false;
    if (clean(selected.id) === 'all') return true;
    if (clean(item && item.roundId) === clean(selected.id)) return true;
    const selectedNumber = Math.max(0, Math.round(finiteNumber(selected.number, 0)));
    const labelMatch = clean(item && item.roundLabel).match(/(?:test\s*)?round\s*(\d+)/i);
    return selectedNumber > 0 && labelMatch && Number(labelMatch[1]) === selectedNumber;
  }

  function dedupeOverallFeedbacks() {
    if (overallFeedbacks.length < 2) return false;
    const newestByTesterRound = new Map();
    overallFeedbacks.forEach(function (item, index) {
      const testerKey = clean(item && item.testerId).toLowerCase();
      const roundKey = clean(item && item.roundId) || clean(item && item.roundLabel).toLowerCase() || 'all';
      const key = testerKey + '|' + roundKey;
      const existing = newestByTesterRound.get(key);
      if (!existing || String(item && item.submittedAt || '').localeCompare(String(existing.item && existing.item.submittedAt || '')) >= 0) {
        newestByTesterRound.set(key, { item: item, index: index });
      }
    });
    const keep = new Set(Array.from(newestByTesterRound.values()).map(function (entry) { return entry.index; }));
    if (keep.size === overallFeedbacks.length) return false;
    const deduped = overallFeedbacks.filter(function (_item, index) { return keep.has(index); });
    overallFeedbacks.splice.apply(overallFeedbacks, [0, overallFeedbacks.length].concat(deduped));
    return true;
  }

  function saveOverallFeedback(details) {
    const data = details && typeof details === 'object' ? details : {};
    const testerId = clean(data.testerId);
    const feedback = text(data.feedback || '').trim().slice(0, 10000);
    if (!testerId) return { ok: false, status: 403, error: 'Forbidden' };
    if (!feedback) return { ok: false, status: 400, error: 'Enter feedback or a suggestion before saving.' };
    if (!notesLoaded) return { ok: false, status: 503, error: 'Feedback could not be saved. Please try again in a minute.', persisted: false };
    const roundId = clean(currentReviewRound.id || 'all');
    const submittedAt = new Date().toISOString();
    const matchingIndexes = [];
    overallFeedbacks.forEach(function (item, index) {
      if (clean(item && item.testerId).toLowerCase() === testerId.toLowerCase() && feedbackBelongsToRound(item, currentReviewRound)) matchingIndexes.push(index);
    });
    const previous = matchingIndexes.length ? overallFeedbacks[matchingIndexes[matchingIndexes.length - 1]] : null;
    const saved = normalizeOverallFeedback({
      feedbackId: previous && previous.feedbackId,
      testerId: testerId,
      testerName: data.testerName || previous && previous.testerName || 'Tester',
      feedback: feedback,
      submittedAt: submittedAt,
      roundId: roundId,
      roundLabel: clean(currentReviewRound.label || 'Current test round')
    });
    for (let index = matchingIndexes.length - 1; index >= 0; index -= 1) overallFeedbacks.splice(matchingIndexes[index], 1);
    overallFeedbacks.push(saved);
    writeOverallFeedbacks();
    return { ok: true, updated: matchingIndexes.length > 0, feedback: clone(saved), round: clone(currentReviewRound) };
  }

  function startReviewRound(details) {
    const data = details && typeof details === 'object' ? details : {};
    if (!notesLoaded) return { ok: false, status: 503, error: 'Scan history unavailable.', persisted: false };
    ensureReviewRoundHistory();
    const highestNumber = reviewRounds.reduce(function (highest, item) { return Math.max(highest, Math.round(finiteNumber(item.number, 0))); }, 0);
    const nextNumber = Math.max(1, highestNumber + 1);
    const startedAt = new Date().toISOString();
    currentReviewRound = addOrReplaceReviewRound({
      id: 'round-' + nextNumber + '-' + Date.now().toString(36),
      number: nextNumber,
      label: clean(data.label) || ('Test Round ' + nextNumber),
      startedAt: startedAt
    });
    writeReviewRound();
    return { ok: true, round: clone(currentReviewRound), rounds: publicReviewRounds() };
  }

  function feedbackForRound(selectedRound) {
    const round = selectedRound && typeof selectedRound === 'object' ? selectedRound : resolveReviewRound(selectedRound);
    if (!round || clean(round.id) === 'all') return clone(overallFeedbacks.filter(function (item) { return String(item.submittedAt || '') >= FEEDBACK_ARCHIVE_CUTOFF; })).sort(function (a, b) { return String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')); });
    const selectedNumber = Math.max(0, Math.round(finiteNumber(round.number, 0)));
    return clone(overallFeedbacks.filter(function (item) {
      if (clean(item.roundId) === clean(round.id)) return true;
      const labelMatch = clean(item.roundLabel).match(/(?:test\s*)?round\s*(\d+)/i);
      return selectedNumber > 0 && labelMatch && Number(labelMatch[1]) === selectedNumber;
    })).sort(function (a, b) { return String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')); });
  }

  function updateReview(details) {
    const data = details && typeof details === 'object' ? details : {};
    const identifiers = Array.from(new Set([].concat(Array.isArray(data.eventIds) ? data.eventIds : [], data.eventId || []).map(clean).filter(Boolean)));
    const incoming = data.review && typeof data.review === 'object' ? data.review : data;
    const updatedAt = new Date().toISOString();
    const matching = changeScans(identifiers, function (event) {
      event.review = normalizeReview(Object.assign({}, event.review || {}, incoming, { updatedAt: updatedAt }));
    });
    if (!matching.length) return Object.assign({}, NOT_FOUND);
    return { ok: true, eventId: matching[0].eventId, eventIds: matching.map(function (event) { return event.eventId; }), review: clone(matching[0].review) };
  }

  function eventDateKey(event) {
    return dateKey(datePartsInZone(new Date(event.timestamp), timezone));
  }

  function testerUsageSummary(testerAccounts) {
    const map = new Map();
    (Array.isArray(testerAccounts) ? testerAccounts : []).forEach(function (account) {
      map.set(account.id, {
        testerId: account.id,
        testerName: account.name,
        totalScans: 0,
        qualifyingScans: 0,
        duplicateScans: 0,
        paidApiScans: 0,
        failuresOrReviewScans: 0,
        firstScanAt: '',
        lastScanAt: ''
      });
    });
    events.forEach(function (event) {
      if (!event.testerId) return;
      let row = map.get(event.testerId);
      if (!row) {
        row = { testerId: event.testerId, testerName: event.testerName || 'Unknown tester', totalScans: 0, qualifyingScans: 0, duplicateScans: 0, paidApiScans: 0, failuresOrReviewScans: 0, firstScanAt: '', lastScanAt: '' };
        map.set(event.testerId, row);
      }
      row.totalScans += 1;
      if (event.qualifyingScan === false) row.duplicateScans += 1;
      else row.qualifyingScans += 1;
      if (event.paidApiUse) row.paidApiScans += 1;
      if (event.failureCategory || event.reviewRequired || event.userFlag && event.userFlag.flagged) row.failuresOrReviewScans += 1;
      if (!row.firstScanAt || event.timestamp < row.firstScanAt) row.firstScanAt = event.timestamp;
      if (!row.lastScanAt || event.timestamp > row.lastScanAt) row.lastScanAt = event.timestamp;
    });
    return Array.from(map.values()).sort(function (a, b) { return b.totalScans - a.totalScans || a.testerName.localeCompare(b.testerName); });
  }

  // Read-only classification overlay. Original scan/account records are never rewritten.
  const activityEvidence = JSON.parse(fs.readFileSync(path.join(__dirname,'activity-evidence-v388.json'),'utf8'));
  if(activityEvidence.schema!==1||!Array.isArray(activityEvidence.events)||!Array.isArray(activityEvidence.accounts))throw new Error('Invalid activity evidence');
  const activityEventEvidence=new Map(),activityAccountEvidence=new Map();
  for(const [rows,map] of [[activityEvidence.events,activityEventEvidence],[activityEvidence.accounts,activityAccountEvidence]])for(const row of rows){
    if(!row||!clean(row.id)||!['internal','outside'].includes(row.classification)||!clean(row.reason)||!clean(row.source)||map.has(row.id))throw new Error('Invalid or conflicting activity classification');
    map.set(row.id,row);
  }
  function activitySummary(options){
    const accounts=new Map((options.testerAccounts||[]).map(a=>[clean(a.id),a]));
    const selected=resolveReviewRound(options.roundId||'current'),window=reviewRoundWindow(selected);
    const counts={internal:0,outside:0,unknown:0,total:0};const reasons={administrator:0,identifiedTest:0,confirmedOutside:0,unidentified:0};
    for(const event of events){const time=Date.parse(event.timestamp||'');if(!Number.isFinite(time)||time<window.start||time>=window.end)continue;
      const account=accounts.get(clean(event.testerId));const evidence=activityEventEvidence.get(clean(event.eventId))||activityAccountEvidence.get(clean(event.testerId));
      let kind='unknown',reason='unidentified';
      if(account&&account.isAdministrator===true){kind='internal';reason='administrator';}
      else if(evidence){kind=evidence.classification;reason=kind==='internal'?'identifiedTest':'confirmedOutside';}
      counts[kind]++;counts.total++;reasons[reason]++;
    }
    return {selectedRound:selected,counts:counts,reasons:reasons,unit:'Stored scan events (including repeat attempts)',notes:'Internal requires a recognized administrator account or explicit retained test evidence. Outside requires confirmed outside identity. Other historical and guest activity remains unknown. Counts are scans, not unique visitors.'};
  }
  function summary(options) {
    const summaryOptions = options && typeof options === 'object' ? options : {};
    const now = new Date();
    const todayDate = dateKey(datePartsInZone(now, timezone));
    const cycle = billingCycle(now, timezone, billingCycleDay);
    const todayEvents = events.filter(function (event) { return eventDateKey(event) === todayDate; });
    const cycleEvents = events.filter(function (event) {
      const key = eventDateKey(event);
      return key >= cycle.startDate && key < cycle.endDateExclusive;
    });
    const allGroups = groupReviewEvents(events.filter(function (event) { return !isNonQualifyingOutcome(event); }), true);
    const firstEventAt = events.length ? events.reduce(function (earliest, event) { return !earliest || event.timestamp < earliest ? event.timestamp : earliest; }, '') : startedAt;
    return {
      ok: true,
      version: backendVersion,
      analyticsVersion: MODULE_VERSION,
      activity: activitySummary(summaryOptions),
      timezone: timezone,
      trackingStartedAt: firstEventAt,
      generatedAt: now.toISOString(),
      periods: {
        today: Object.assign({ label: 'Today', startDate: todayDate, endDateInclusive: todayDate }, periodTotals(todayEvents, events, allGroups)),
        billingCycle: Object.assign({ label: 'Current provider billing cycle', startDate: cycle.startDate, endDateExclusive: cycle.endDateExclusive }, periodTotals(cycleEvents, events, allGroups)),
        grandTotal: Object.assign({ label: 'Grand total since tracking began', startDate: firstEventAt.slice(0, 10), endDateInclusive: todayDate }, periodTotals(events, events, allGroups))
      },
      registeredTesters: Array.isArray(summaryOptions.testerAccounts) ? summaryOptions.testerAccounts.length : 0,
      testerUsage: testerUsageSummary(summaryOptions.testerAccounts),
      storage: health().storage
    };
  }

  function queue(options) {
    const query = options && typeof options === 'object' ? options : {};
    const limit = Math.max(1, Math.min(500, Math.round(finiteNumber(query.limit, 200))));
    const includeReviewed = query.includeReviewed !== false;
    const qualifyingOnly = query.qualifyingOnly === true;
    const includeArchived = query.includeArchived === true;
    const order = clean(query.order).toLowerCase() === 'newest' ? 'newest' : 'oldest';
    const requestedFilter = clean(query.filter).toLowerCase();
    const filter = ['unreviewed', 'reviewed', 'user-flagged', 'automatic-flags', 'acceptable', 'needs-improvement', 'incorrect', 'all'].indexOf(requestedFilter) >= 0
      ? requestedFilter
      : (includeReviewed ? 'all' : 'unreviewed');
    ensureReviewRoundHistory();
    const selectedRound = includeArchived ? resolveReviewRound('all') : resolveReviewRound(query.roundId || 'current');
    const selectedWindow = reviewRoundWindow(selectedRound);
    const eligibleEvents = events.filter(function (event) {
      if (qualifyingOnly && isNonQualifyingOutcome(event)) return false;
      const eventTime = timestampMilliseconds(event.timestamp);
      return eventTime >= selectedWindow.start && eventTime < selectedWindow.end;
    });
    const grouped = groupReviewEvents(eligibleEvents);
    const counts = {
      total: grouped.length,
      uniqueInputs: new Set(eligibleEvents.map(function (event) { return String(event.inputExact || ''); })).size,
      totalRuns: eligibleEvents.length,
      unreviewed: grouped.filter(function (event) { return !(event.review && event.review.reviewed); }).length,
      reviewed: grouped.filter(function (event) { return event.review && event.review.reviewed; }).length,
      userFlagged: grouped.filter(function (event) { return event.userFlag && event.userFlag.flagged; }).length,
      automaticallyFlagged: grouped.filter(function (event) { return event.automaticFlag || event.reviewRequired || event.failureCategory; }).length,
      acceptable: grouped.filter(function (event) { return (event.testerFeedbacks || []).some(function (feedback) { return feedback.rating === 'Acceptable'; }); }).length,
      needsImprovement: grouped.filter(function (event) { return (event.testerFeedbacks || []).some(function (feedback) { return feedback.rating === 'Needs Improvement'; }); }).length,
      incorrect: grouped.filter(function (event) { return (event.testerFeedbacks || []).some(function (feedback) { return feedback.rating === 'Incorrect'; }); }).length,
      rawAttempts: eligibleEvents.length,
      repeatedAttempts: Math.max(0, eligibleEvents.length - grouped.length),
      archived: 0,
      overallFeedback: feedbackForRound(selectedRound).length
    };
    let source = grouped.filter(function (event) {
      const reviewed = !!(event.review && event.review.reviewed);
      const userFlagged = !!(event.userFlag && event.userFlag.flagged);
      const automaticallyFlagged = !!(event.automaticFlag || event.reviewRequired || event.failureCategory);
      if (filter === 'unreviewed') return !reviewed;
      if (filter === 'reviewed') return reviewed;
      if (filter === 'user-flagged') return userFlagged;
      if (filter === 'automatic-flags') return automaticallyFlagged;
      const feedbacks = Array.isArray(event.testerFeedbacks) ? event.testerFeedbacks : [];
      if (filter === 'acceptable') return feedbacks.some(function (feedback) { return feedback.rating === 'Acceptable'; });
      if (filter === 'needs-improvement') return feedbacks.some(function (feedback) { return feedback.rating === 'Needs Improvement'; });
      if (filter === 'incorrect') return feedbacks.some(function (feedback) { return feedback.rating === 'Incorrect'; });
      return true;
    });
    source.sort(function (a, b) {
      const left = timestampMilliseconds(a.displayTimestamp || a.timestamp || a.pendingSinceAt || a.firstSeenAt);
      const right = timestampMilliseconds(b.displayTimestamp || b.timestamp || b.pendingSinceAt || b.firstSeenAt);
      if (left !== right) return order === 'newest' ? right - left : left - right;
      const leftId = clean(a.reviewGroupId || a.eventId || '');
      const rightId = clean(b.reviewGroupId || b.eventId || '');
      return order === 'newest' ? rightId.localeCompare(leftId) : leftId.localeCompare(rightId);
    });
    const selected = withRaw(source.slice(0, limit)).map(function (event) {
      const copy = clone(event);
      copy.reviewOrder = order;
      return copy;
    });
    return {
      ok: true,
      version: backendVersion,
      analyticsVersion: MODULE_VERSION,
      count: selected.length,
      counts: counts,
      filter: filter,
      order: order,
      round: clone(selectedRound),
      selectedRound: clone(selectedRound),
      currentRound: clone(currentReviewRound),
      rounds: publicReviewRounds(),
      includeArchived: includeArchived,
      overallFeedbacks: feedbackForRound(selectedRound),
      events: selected
    };
  }

  function recent(options) {
    const query = options && typeof options === 'object' ? options : {};
    const limit = Math.max(1, Math.min(500, Math.round(finiteNumber(query.limit, 100))));
    let source = events.slice().reverse();
    if (clean(query.outcome)) source = source.filter(function (event) { return event.outcome === clean(query.outcome).toUpperCase(); });
    if (query.reviewOnly) source = source.filter(function (event) { return event.reviewRequired || event.userFlag && event.userFlag.flagged; });
    return { ok: true, version: backendVersion, count: Math.min(limit, source.length), events: clone(withRaw(source.slice(0, limit))) };
  }

  function exportData(options) {
    const exportOptions = options && typeof options === 'object' ? options : {};
    return {
      ok: true,
      version: backendVersion,
      analyticsVersion: MODULE_VERSION,
      exportedAt: new Date().toISOString(),
      summary: summary(exportOptions),
      reviewQueue: queue({ limit: 500, includeReviewed: true, includeArchived: true }),
      currentReviewRound: clone(currentReviewRound),
      reviewRounds: publicReviewRounds(),
      // Dec 8, 2026 (Cary): feedback before the cutoff is archived off the Review page; still stored and exported.
      overallFeedbacks: clone(overallFeedbacks.filter(function (item) { return String(item.submittedAt || '') >= FEEDBACK_ARCHIVE_CUTOFF; })),
      archivedOverallFeedbacks: clone(overallFeedbacks.filter(function (item) { return String(item.submittedAt || '') < FEEDBACK_ARCHIVE_CUTOFF; })),
      events: clone(events)
    };
  }

  // Asked for constantly (the host's checks and every page load), so it never reads the history. If saving had stopped, it tries again.
  function checkedHealth() {
    if(!storageReady||!history.trusted())try{underLock(function(){recoverStorage();catchUp();});}catch(error){if(!error||!error.busy)storageFailure('health',error);}
    return health();
  }
  function health() {
    const waiting = waitingNow();
    return {
      version: MODULE_VERSION,
      startedAt: startedAt,
      eventCount: history.count(),
      storage: {
        ready: storageReady,
        directoryConfigured: !!clean(env.AIV_ANALYTICS_STORAGE_DIR),
        directory: storageDir,
        retentionDays: retentionDays,
        memoryLimit: memoryLimit,
        residentRecordCount: recentScans.length,
        durableRecordCount: history.count(),
        historyDays: history.days().length,
        wayBackCurrent: complete5126(waiting),
        waitingScans: waiting,
        saveError: saveError,
        retentionPolicy: "reporting_window_only; durable archive is never automatically purged",
        persistenceFailures: persistenceFailures,
        lastPersistenceError: persistenceError
      },
      billingCycleDay: billingCycleDay,
      timezone: timezone,
      exactInputStored: true,
      exactBackendResultStored: true,
      frontendVisibleResultCaptureEnabled: true,
      duplicateDetectionEnabled: true,
      uniqueReviewGroupingEnabled: true,
      reviewDateDisplaySupported: true,
      reviewFiltersEnabled: true,
      reviewedStatusReversible: true,
      testerFeedbackRatingsEnabled: true,
      testerFeedbackCommentsEnabled: true,
      testerDisclosureTrackingEnabled: true,
      negativeRatingDisclosureReminderEnabled: true,
      testerRatingRemovalEnabled: true,
      exactRepeatedScanGroupingHardened: true,
      overallTesterFeedbackEnabled: true,
      overallTesterFeedbackSinglePerRoundEnabled: true,
      reviewRoundsEnabled: true,
      currentReviewRound: clone(currentReviewRound),
      reviewRounds: publicReviewRounds(),
      roundSelectionEnabled: true,
      providerUsageTrackingEnabled: true,
      releaseCategoryTrackingEnabled: true,
      deviceTypeTrackingEnabled: true,
      responseTimeBandTrackingEnabled: true,
      executionPathTrackingEnabled: true,
      cacheStatusTrackingEnabled: true
    };
  }

  // Everything the Scan Review page shows, one day at a time, so a large history never has to fit in memory (v5127).
  function* streamReview() {
    // First make sure the days say what the history says; nothing that was refused may be shown.
    try { underLock(function () { recoverStorage(); catchUp(); }); } catch (error) { if (!error || !error.busy) throw error; }
    if (!storageLoaded) throw new Error('Scan history unavailable');
    ensureReviewRoundHistory();
    const top = {
      ok: true, version: backendVersion, analyticsVersion: MODULE_VERSION, exportedAt: new Date().toISOString(),
      currentReviewRound: currentReviewRound, reviewRounds: publicReviewRounds(),
      // Dec 8, 2026 (Cary): feedback before the cutoff is archived off the Review page; still stored and exported.
      overallFeedbacks: overallFeedbacks.filter(function (item) { return String(item.submittedAt || '') >= FEEDBACK_ARCHIVE_CUTOFF; }),
      archivedOverallFeedbacks: overallFeedbacks.filter(function (item) { return String(item.submittedAt || '') < FEEDBACK_ARCHIVE_CUTOFF; })
    };
    let comma = '';
    yield JSON.stringify(top).slice(0, -1) + ',"events":[';
    for (const day of history.days()) {
      if (!storageLoaded) throw new Error('Scan history became unavailable');
      const rows = retained(history.readDay(day));
      if (rows.length) { yield comma + rows.map(function (row) { return JSON.stringify(row); }).join(','); comma = ','; }
    }
    yield ']}';
  }

  // Nothing is read in or cleaned up while another server holds the history. Until it is free, new scans wait on the disk.
  try { fs.mkdirSync(storageDir, { recursive: true }); underLock(initialize); }
  catch (error) {
    if (error && error.busy) { try { readSecret(true); } catch (_e) {} hashSecret = hashSecret || crypto.randomBytes(32).toString('hex'); storageReady = false; warn(error); }
    else storageFailure('initialize', error);
  }
  scheduleRetry();

  return Object.freeze({
    streamReview: streamReview,
    // Called when the server is told to stop: scans that still wait are brought in. True when version 5126 would see everything.
    close: function () {
      for (let tries = 0; ; tries += 1) {
        try { return underLock(function () { recoverStorage(); catchUp(); return complete5126(waitingNow()); }); }
        catch (error) { if (!error || !error.busy || tries >= 40) { warn(error); return false; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
      }
    },
    version: MODULE_VERSION,
    health: checkedHealth,
    runScan: runScan,
    recordProviderOperation: recordProviderOperation,
    recordProviderOperations: recordProviderOperations,
    recordOpenAIResponse: recordOpenAIResponse,
    recordOpenAICache: recordOpenAICache,
    recordExternalProviderRequest: recordExternalProviderRequest,
    recordScanEvent: historyOperation(recordScanEvent, "recordScanEvent", "none"),
    updateVisibleResult: historyOperation(updateVisibleResult, "updateVisibleResult", "days"),
    flagEvent: historyOperation(flagEvent, "flagEvent", "days"),
    feedbackEvent: historyOperation(feedbackEvent, "feedbackEvent", "days"),
    saveOverallFeedback: saveOverallFeedback,
    startReviewRound: startReviewRound,
    reviewRounds: publicReviewRounds,
    updateReview: historyOperation(updateReview, "updateReview", "days"),
    summary: historyOperation(summary, "summary", "counts"),
    recent: historyOperation(recent, "recent", "all"),
    queue: historyOperation(queue, "queue", "all"),
    exportData: historyOperation(exportData, "exportData", "full"),
    findEvent: historyOperation(function(identifier){return clone(findEvent(identifier));}, "findEvent", "one"),
    reviewReasons: REVIEW_REASONS.slice(),
    feedbackRatings: FEEDBACK_RATINGS.slice(),
    humanVerdicts: HUMAN_VERDICTS.slice(),
    issueCategories: ISSUE_CATEGORIES.slice(),
    retestResults: RETEST_RESULTS.slice()
  });
}

module.exports = Object.freeze({
  MODULE_VERSION: MODULE_VERSION,
  REVIEW_REASONS: REVIEW_REASONS,
  FEEDBACK_RATINGS: FEEDBACK_RATINGS,
  HUMAN_VERDICTS: HUMAN_VERDICTS,
  ISSUE_CATEGORIES: ISSUE_CATEGORIES,
  RETEST_RESULTS: RETEST_RESULTS,
  createAnalyticsReviewFoundation: createAnalyticsReviewFoundation
});
