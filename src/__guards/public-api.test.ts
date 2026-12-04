import { describe, expect, it } from 'vitest';
import * as engineApi from '../engine.js';
import * as api from '../index.js';
import * as internalApi from '../internal.js';

// Sorted, committed snapshot of every value `../index.js` exports (420). The other value surfaces
// are pinned separately: 73 framework internals on `../internal.js` (INTERNAL_EXPORTS), and 16 heavy
// layout/font-engine values on `../engine.js` (ENGINE_EXPORTS) — see the note on ENGINE_EXPORTS for
// why those are kept off the root barrel. This is the consumer-facing contract: a name appearing here
// that isn't deliberately added is a leak (a raw document mutator or framework internal that bypasses
// capability checks, the write policy, rehearsal or undo-origin tracking), and a name silently
// disappearing is a breaking change. Regenerate with
// `bun -e "console.log(JSON.stringify(Object.keys(await import('./dist/index.js')).sort()))"`
// after `bun run build` (likewise `./dist/engine.js` for ENGINE_EXPORTS), and diff by hand before
// committing — these arrays must change on purpose.
const ROOT_EXPORTS = [
  'ABBREVIATIONS', 'ALIGNMENTS', 'ANCHOR_MARK_PREFIXES', 'ATTRIBUTE_KEY_RE', 'AltJSON', 'AnimalFields', 'BUILTIN_SLOT_ROLES', 'BUILTIN_STYLE_RE', 'BUILTIN_TEMPLATES', 'BackgroundActorFields',
  'Bcp47', 'BeatJSON', 'BeatLinkJSON', 'BinItemJSON', 'BookmarkJSON', 'CAPABILITIES', 'CATEGORY_RULES', 'CHANGE_MARKS', 'COLUMNS', 'COMMAND_ID_RE',
  'CharacterFields', 'ContinuedTexts', 'DEFAULT_PAGE_NUMBERING', 'DEFAULT_PAGINATE_DEPS', 'DEFAULT_SETTINGS', 'DEFAULT_TABLE_READ', 'DEFAULT_TEMPLATE_KEY', 'DIAGNOSTIC_CODES', 'DOCUMENT_KINDS', 'DOC_SCHEMA_VERSION',
  'DOC_TOP_LEVEL_KEYS', 'DocumentImportMetaJSON', 'DocumentJSON', 'DocumentMeta', 'DualDialogueGeometry', 'ELEMENT_COMMANDS', 'EMPTY_SMARTTYPE', 'EMU_PER_CM', 'EMU_PER_HUNDREDTH_INCH', 'EMU_PER_INCH',
  'EMU_PER_OSF_UNIT', 'EMU_PER_POINT', 'ENGLISH_CONTINUEDS', 'ENGLISH_SMARTTYPE', 'ENTER_ON_BLANK', 'ENTITY_COMMANDS', 'ENTITY_FIELD_SCHEMAS', 'ENTITY_KINDS', 'ElementJSON', 'ElementMeta',
  'ElementNumbering', 'ElementOverrides', 'ElementSeed', 'Embed', 'EmbedAt', 'EmbeddedTemplateJSON', 'Emu', 'EmuSigned', 'EntityAttributes', 'EntityJSON',
  'FLOW_KEYS', 'FONT_KEYS', 'FORMAT_MARKS', 'FolderJSON', 'FontFamilyId', 'FontSpec', 'GENERATED_TEMPLATES', 'HASH_VERSION', 'HeaderFooterSpec', 'HexColor',
  'I18nKey', 'ID_PREFIXES', 'INTRO_VARIANTS', 'INVARIANT_CODES', 'ImportMeta', 'JsonValue', 'LAYOUT_ENGINE_VERSION', 'LAYOUT_MODES', 'LINE_ADJUST_MAX', 'LINE_ADJUST_MIN',
  'LINE_SPACING_FACTORS', 'LINE_SPACING_PRESETS', 'LOCALE_SCRIPT_WORDS', 'LOCALIZED_TEMPLATE_KEYS', 'LOGICAL_FONT_FAMILIES', 'LabelSegment', 'LaneJSON', 'Lines', 'LocationFields', 'LockedLabelOutOfOrderError',
  'MARK_COMMANDS', 'MAX_POSITION_LENGTH', 'MAY_END_ABBREVIATIONS', 'MIGRATION_STEPS', 'MacroAlias', 'MacroRecord', 'MacroSeed', 'NON_PRINTING_ROLES', 'NOTE_SEVERITIES', 'NOTE_SOURCES',
  'NOTE_STATUSES', 'NOTE_TYPE_SEEDS', 'NUMBER_MODES', 'NUMBER_POSITIONS', 'NoteAnchor', 'NoteJSON', 'NoteReplyJSON', 'NoteSeverity', 'NoteSource', 'NoteStatus',
  'NoteTypeJSON', 'NoteTypeSeed', 'NumberGapExhaustedError', 'NumberLabel', 'NumberingSpec', 'ORIGIN_KINDS', 'OmitRecord', 'PAGE_SETUP_COMMANDS', 'PAGINATION_CATEGORIES', 'PAPER_SIZES',
  'POSITION_DIGITS', 'PageLockJSON', 'PageNumberingRule', 'PageSpec', 'PaginationRules', 'PlotColumnJSON', 'ProductionItemFields', 'ProductionJSON', 'REASON_CODES', 'REASON_LABEL_KEYS',
  'REMAPPED_PREFIXES', 'REVISION_COLOR_SEEDS', 'REVISION_COMMANDS', 'REVISION_DISPLAYS', 'ROLE_DEFAULT_SPLIT', 'ROOT_REQUIRED_KEYS', 'ROOT_STYLE_DEFAULTS', 'RevisionColorSeed', 'RevisionSetJSON', 'RevisionsJSON',
  'SCENE_BOUNDARY_ROLES', 'SCENE_ROLES', 'SCREENPLAY_MACRO_SEEDS', 'SCRIPT_LOCALES', 'SMARTTYPE_COMMANDS', 'SMARTTYPE_LISTS', 'SPEAKER_ROLES', 'SPEECH_MEMBER_ROLES', 'SPLIT_RULES', 'STORED_SMARTTYPE_LISTS',
  'STYLE_ROLES', 'SYSTEM_ACTOR', 'SceneJSON', 'SceneNumberingDisplay', 'SceneVersionJSON', 'SettingsJSON', 'ShotJSON', 'SmartTypeEntryJSON', 'SmartTypeJSON', 'SmartTypeSeed',
  'SoundMusicFields', 'SpellingJSON', 'StorylineJSON', 'StyleDef', 'StyleDefaults', 'StyleFlow', 'StyleIdSchema', 'SuggestionItemJSON', 'SuggestionSetJSON', 'TAB_STOP_EMU',
  'TAG_CATEGORY_SEEDS', 'TEMPLATE_CATEGORIES', 'TEMPLATE_ISSUE_CODES', 'TEMPLATE_SCHEMA_VERSION', 'TEMPLATE_SEED_KEYS', 'TEXT_COMMANDS', 'TEXT_DIRECTIONS', 'TITLE_FIELDS', 'TITLE_PAGE_STYLES', 'TOKEN_NAMES',
  'TRACKED_ORIGIN_KINDS', 'TRACK_CHANGE_VIEWS', 'TRAIT_DEF_SEEDS', 'TableReadJSON', 'TagCategoryJSON', 'TagCategorySeed', 'TagJSON', 'TagTextStyle', 'TemplateJSON', 'TextAttrs',
  'TextJSON', 'TextRun', 'Timestamp', 'TitlePageJSON', 'TitlePageLayout', 'TokenString', 'TrackChangeRecord', 'TrackChangesJSON', 'TraitDefJSON', 'TraitDefSeed',
  'TransactionOrigin', 'UNDERLINE_KINDS', 'UNDO_CLEAR_REASONS', 'UNICODE_VERSION', 'UNIMPLEMENTED_INVARIANTS', 'VehicleFields', 'VoiceJSON', 'WRITING_CORE_VERSION', 'WardrobeFields', 'WireDocPos',
  'WireRange', 'WriterJSON', 'addBuiltinCommands', 'alphabetFor', 'applyRevisionDisplay', 'applyTemplate', 'assignNumbers', 'authoredTemplate', 'autoAdjustLines', 'basePitchOf',
  'bidiClass', 'bidiLevels', 'bottomReserve', 'breakOpportunities', 'buildElementIndex', 'builtinStyleId', 'builtinStyleSlug', 'canonicalElementText', 'canonicalJSON', 'categoryOf',
  'childSeq', 'clampDeltaRight', 'compareLabels', 'comparePositions', 'computeHashVector', 'contdCueLine', 'contextPass', 'createCommandRegistry', 'createDocument', 'createLayoutEngine',
  'createParagraphCache', 'createSeededIdSource', 'createSessionOrigins', 'createSessionUndo', 'cryptoIdSource', 'cueDisplayText', 'decodeRelativePosition', 'defaultLocaleData', 'defaultPagination', 'defineCommand',
  'deltaToTextJSON', 'deterministicId', 'dialogueRows', 'disabledFooter', 'distributeEighths', 'docVersionOf', 'documentFromJSON', 'documentToJSON', 'drawNumbers', 'dualGeometry',
  'dualMinHead', 'dualSideBox', 'eastAsianWidth', 'effectiveStyleHash', 'elementContentHash', 'elementRevisionMarks', 'embedWidth', 'emptyTextJSON', 'emuFromFontUnits', 'emuToInches',
  'encodeRelativePosition', 'enterAction', 'entityContentHash', 'entityNameKey', 'estimateParagraphBytes', 'executeBatch', 'executeCommand', 'exportTemplate', 'firstPara', 'flowTo',
  'formBlocks', 'formRows', 'formatEighths', 'formatNumberLabel', 'formatRevisionDate', 'formatRunningTime', 'fromPortablePos', 'generalCategory', 'generateBetween', 'getBuiltinTemplate',
  'getCommand', 'graphemeBreakProperty', 'graphemeClusters', 'harvest', 'idKind', 'idSchema', 'inchesToEmu', 'indicesToLetters', 'isCourierFamily', 'isId',
  'isMarkKey', 'isNewerThanCode', 'isPortablePos', 'isStyleId', 'iso15924', 'itemize', 'keepChains', 'lastPara', 'layoutAdvance', 'layoutDual',
  'layoutParagraph', 'layoutRow', 'layoutRows', 'legalDialogueSplit', 'legalSideSplit', 'letterPage', 'letters', 'lettersToIndices', 'lineBreakClass', 'listBuiltinTemplates',
  'listCommands', 'loadDictionary', 'localizeTemplate', 'makeContinueds', 'makeDisplayText', 'materializeDocument', 'measureItem', 'migrateDocument', 'minLegalHead', 'mirrorChar',
  'mirrorTemplate', 'moreLine', 'newDualGroupId', 'newId', 'nextCluster', 'normalizeKey', 'nullShaper', 'openDocument', 'packetHash', 'pageContdLine',
  'pageGeometryOf', 'pageOf', 'paginate', 'panelHeadings', 'paraFlags', 'paragraphCacheBound', 'parseSceneHeading', 'parseTokenString', 'pointToPosition', 'pointsToEmu',
  'positionAbove', 'positionBelow', 'positionBetween', 'positionToCaret', 'preSeq', 'previousCluster', 'queryLetter', 'readTextJSON', 'registerBuiltinCommands', 'registerCommand',
  'registerInvariants', 'remapDocumentIds', 'renderTokenString', 'reorderVisual', 'resolveParagraphLevel', 'resolveStyle', 'revisionLabel', 'revisionReport', 'revisionShortName', 'roleForImportedStyle',
  'rootStyle', 'roundHalfEven', 'rowMinHead', 'rowsHeight', 'runningTime', 'scanText', 'sceneContentHash', 'sceneContinuedBottom', 'sceneContinuedTop', 'sceneEighths',
  'sceneHeadingNumbering', 'screenplayStandard', 'script', 'selectionRects', 'sentenceBoundaries', 'sentenceBreakProperty', 'sentenceEnds', 'sha256Bytes', 'sha256Hex', 'shiftTabAction',
  'shotContentHash', 'sizeEmuFromPoints', 'sliceTextJSON', 'smallCapsRuns', 'spaceBeforeOf', 'specialCharWidth', 'splitDialogue', 'splitDual', 'splitRowSides', 'splitSide',
  'standardHeader', 'standardTitlePageSeeds', 'stripExtension', 'styleDef', 'synthesizedCue', 'tabAction', 'tabAdvance', 'templateHash', 'textJSONFromPlain', 'textJSONToDelta',
  'textOutline', 'titleFromKey', 'toPortablePos', 'treatment', 'upperCaseWithMap', 'validateDocument', 'validateTemplate', 'verticalDrama', 'wordBoundaries', 'wordBreakProperty',
].sort();

// Sorted, committed snapshot of every value `../engine.js` exports (16). This is the heavy layout +
// font engine deliberately kept OFF the root barrel: `layoutDocument` and the font registry/shaper it
// uses pull in ~10 MB of generated font-metric and face-registry tables, so re-exporting them from the
// root would force every consumer of the root (the document model, id utilities, commands) to bundle
// those tables eagerly — the web app could not tree-shake them into a lazy chunk. Importing anything
// from `../engine.js` opts into that payload; see `src/engine.ts` and the layout/engine-hook.ts note.
// The root still exports the lightweight layout *types* (DocLayout/…), which are erased at build time
// and so never appear here. Regenerate against `./dist/engine.js` the same way as ROOT_EXPORTS.
const ENGINE_EXPORTS = [
  'FONT_ALIASES', 'FWM_FORMAT_VERSION', 'FWM_MAGIC', 'HARFBUZZ_CORE_VERSION', 'advanceTableFor', 'aliasFor', 'cjkRegion', 'createFontRegistry', 'createHarfBuzzShaper', 'decodeFwm',
  'encodeFwm', 'fallbackChain', 'getRawFilledPages', 'layoutDocument', 'scriptOf', 'tofuFace',
].sort();

// Sorted, committed snapshot of every value `../internal.js` exports. Regenerate the same way,
// against `./dist/internal.js`. A consumer imports from here only when it is itself extending the
// command framework (a new command, a new invariant, an importer writing raw document records) —
// see the file header comment in `src/internal.ts`.
const INTERNAL_EXPORTS = [
  'BUILTIN_STYLE_ROLES', 'CROCKFORD_ALPHABET', 'OrderIndex', 'STYLE_NESTED_KEYS', 'TEMPLATE_JSON_MAP_KEYS',
  'TEMPLATE_SCALAR_KEYS', 'UNMARKED_ORIGIN_KINDS', 'allTexts', 'bodyElements', 'camelKey', 'childMap',
  'computeDialogueBlocks', 'computeOutlineTree', 'computeScenes', 'createElement', 'createValidationContext',
  'documentLanguage', 'dualGroupOf', 'dualRuns', 'elementIdsBetween', 'embedTemplate', 'encodeBase32Bytes', 'encodeUlidBody',
  'fdxLeftIndentToEmu', 'fdxRightIndentToEmu', 'fdxSpaceBeforeToLines', 'generatePositions', 'getMap',
  'inheritedAttributes', 'insertAttributes', 'insertElementRecord', 'invalidatePositionCache', 'issue', 'lang', 'lastPosition', 'mapStyle',
  'matchesPrefix', 'mergeElements', 'nextBoundary', 'orderElements', 'orderRange', 'osfToEmu', 'policyDelete',
  'policyInsert', 'positionAfter', 'previousBoundary', 'rankSuggestions', 'readCollection', 'readElementRecord',
  'readEmbeddedTemplate', 'readEntity', 'readJSONMap', 'readNote', 'readStyle', 'readTextKeyed',
  'rebalanceDegenerateRuns', 'rebalancePositions', 'relPos', 'removeElement', 'repairDualRuns', 'resolveRange', 'resolveWirePos', 'setJSONMap',
  'snapToHundredthInch', 'sortedRecords', 'styleChain', 'systemOrigin', 'touchElement', 'writeElementRecord',
  'writeEntity', 'writePolicy', 'writeStyle', 'writeTextJSON',
].sort();

describe('public API', () => {
  it('exports the M1 entry points', () => {
    for (const name of [
      'inchesToEmu', 'canonicalJSON', 'sha256Hex', 'newId', 'deterministicId', 'positionBetween', 'TemplateJSON', 'DocumentJSON',
      'resolveStyle', 'validateTemplate', 'enterAction', 'BUILTIN_TEMPLATES', 'getBuiltinTemplate', 'localizeTemplate', 'createDocument',
      'documentToJSON', 'materializeDocument', 'applyTemplate', 'exportTemplate', 'migrateDocument', 'DOC_SCHEMA_VERSION', 'validateDocument',
      'openDocument', 'parseSceneHeading', 'elementContentHash', 'sceneContentHash', 'registerBuiltinCommands', 'executeBatch',
      'executeCommand', 'createSessionOrigins', 'createSessionUndo', 'harvest', 'normalizeKey',
    ]) expect(api, name).toHaveProperty(name);
  });

  it('declares each closed vocabulary once', () => {
    expect(api.ENTITY_KINDS).toHaveLength(26);
    expect(api.STYLE_ROLES).toHaveLength(27);
    expect(api.DOC_TOP_LEVEL_KEYS).toHaveLength(30);
    expect(api.NUMBER_MODES).toEqual(['1AB', '1A2', 'AB2', 'BA2', 'romanUpper', 'romanLower']);
    expect(api.TOKEN_NAMES).toHaveLength(24);
    expect(api.PAGINATION_CATEGORIES).toHaveLength(11);
  });

  it('pins the root package surface exactly — any addition or removal must be deliberate', () => {
    expect(Object.keys(api).sort()).toEqual(ROOT_EXPORTS);
  });

  it('pins the ./engine subpath surface exactly — any addition or removal must be deliberate', () => {
    expect(Object.keys(engineApi).sort()).toEqual(ENGINE_EXPORTS);
  });

  it('pins the ./internal surface exactly — any addition or removal must be deliberate', () => {
    expect(Object.keys(internalApi).sort()).toEqual(INTERNAL_EXPORTS);
  });

  it('never exports a name on both the root and the internal surface', () => {
    const overlap = ROOT_EXPORTS.filter((name) => INTERNAL_EXPORTS.includes(name));
    expect(overlap).toEqual([]);
  });

  it('keeps the heavy engine VALUES off the root surface so the web app can tree-shake them', () => {
    // The ~10 MB font/layout runtime lives only on `../engine.js` (loaded lazily behind a dynamic
    // import by the editor). A value leaking back onto the root barrel would drag those tables into
    // every consumer's initial bundle — exactly the regression the subpath split exists to prevent.
    const overlap = ENGINE_EXPORTS.filter((name) => ROOT_EXPORTS.includes(name) || INTERNAL_EXPORTS.includes(name));
    expect(overlap).toEqual([]);
  });

  it('keeps raw document mutators and framework internals off the root surface', () => {
    // The names Task 29/30 review flagged as leaking (raw mutators that bypass capability
    // checks/write policy/rehearsal/undo tracking, plus low-level Yjs plumbing): these must be
    // reachable only via `../internal.js`, never `../index.js`.
    for (const name of [
      'createElement', 'removeElement', 'mergeElements', 'writeElementRecord', 'insertElementRecord',
      'writePolicy', 'touchElement', 'positionAfter', 'styleChain', 'childMap', 'getMap', 'setJSONMap',
      'readJSONMap', 'issue', 'lang', 'encodeUlidBody', 'camelKey', 'snapToHundredthInch', 'systemOrigin',
    ]) {
      expect(api, name).not.toHaveProperty(name);
      expect(internalApi, name).toHaveProperty(name);
    }
  });
});
