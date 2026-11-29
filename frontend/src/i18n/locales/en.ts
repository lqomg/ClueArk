export type WebTranslationKey =
  | 'app.tagline'
  | 'auth.acceptTerms'
  | 'auth.acceptTermsRequired'
  | 'auth.backToLogin'
  | 'auth.brandDescription'
  | 'auth.brandHeadlineAccent'
  | 'auth.brandHeadlineLine1'
  | 'auth.codeLabel'
  | 'auth.codeSentLogin'
  | 'auth.codeSentRegister'
  | 'auth.confirmPassword'
  | 'auth.confirmPlaceholder'
  | 'auth.conjunctionAnd'
  | 'auth.continueWithGoogle'
  | 'auth.email'
  | 'auth.emailPlaceholder'
  | 'auth.emailRegisterInstead'
  | 'auth.forgotPassword'
  | 'auth.forgotPasswordQuestion'
  | 'auth.forgotSubtitle'
  | 'auth.googleLoginFailed'
  | 'auth.googleUnavailable'
  | 'auth.emailAlreadyRegistered'
  | 'auth.goLogin'
  | 'auth.hasAccount'
  | 'auth.login'
  | 'auth.loginFailed'
  | 'auth.loginModeNav'
  | 'auth.loginSubtitle'
  | 'auth.loginSubtitlePhone'
  | 'auth.dialogEyebrow'
  | 'auth.dialogTitle'
  | 'auth.dialogSubtitle'
  | 'auth.dialogRegisterHint'
  | 'auth.dialogKeepBrowsing'
  | 'public.discoveryEyebrow'
  | 'public.discoveryTitle'
  | 'public.discoveryTitleAccent'
  | 'public.discoverySubtitle'
  | 'public.seoTitle'
  | 'public.seoDescription'
  | 'public.searchPlaceholder'
  | 'public.searchAction'
  | 'public.heroHint'
  | 'public.examplesEyebrow'
  | 'public.examplesTitle'
  | 'public.officialUpdated'
  | 'public.importantOnly'
  | 'public.noComplexSetup'
  | 'public.channelsEyebrow'
  | 'public.channelsTitle'
  | 'public.channelsSubtitle'
  | 'public.channelsCount'
  | 'public.all'
  | 'public.categoryPerson'
  | 'public.categoryCompany'
  | 'public.categoryPolicy'
  | 'public.categoryTechnology'
  | 'public.categoryBusiness'
  | 'public.categoryEvent'
  | 'public.categoryOther'
  | 'public.episodes'
  | 'public.latestDevelopment'
  | 'public.liveUpdating'
  | 'public.sources'
  | 'public.subscribe'
  | 'public.subscribed'
  | 'public.subscribeSuccess'
  | 'public.subscribeFailed'
  | 'public.loginContext'
  | 'public.startCreate'
  | 'public.manifestoEyebrow'
  | 'public.manifestoTitle'
  | 'public.manifestoBody'
  | 'public.howEyebrow'
  | 'public.howTitle'
  | 'public.howBody'
  | 'public.howStepOne'
  | 'public.howStepOneBody'
  | 'public.howStepTwo'
  | 'public.howStepTwoBody'
  | 'public.howStepThree'
  | 'public.howStepThreeBody'
  | 'public.loading'
  | 'public.empty'
  | 'public.navLabel'
  | 'public.navDiscover'
  | 'public.navMethod'
  | 'public.navHelp'
  | 'public.themeToggle'
  | 'public.openWorkspace'
  | 'public.navDownload'
  | 'public.downloadEyebrow'
  | 'public.downloadTitle'
  | 'public.downloadSubtitle'
  | 'public.downloadIosNote'
  | 'public.downloadAndroidNote'
  | 'public.downloadWindowsNote'
  | 'public.downloadMacosNote'
  | 'public.downloadAppStore'
  | 'public.downloadGooglePlay'
  | 'public.downloadApk'
  | 'public.downloadWindowsExe'
  | 'public.downloadMsi'
  | 'public.downloadMacosBtn'
  | 'public.faqEyebrow'
  | 'public.faqTitle'
  | 'public.faqQ1'
  | 'public.faqA1'
  | 'public.faqQ2'
  | 'public.faqA2'
  | 'public.faqQ3'
  | 'public.faqA3'
  | 'public.faqQ4'
  | 'public.faqA4'
  | 'public.faqQ5'
  | 'public.faqA5'
  | 'public.faqQ6'
  | 'public.faqA6'
  | 'public.supportTitle'
  | 'public.supportBody'
  | 'auth.heroTitle'
  | 'auth.heroSub'
  | 'auth.newPassword'
  | 'auth.noAccount'
  | 'auth.orDivider'
  | 'auth.otpMode'
  | 'auth.phone'
  | 'auth.phoneHint'
  | 'auth.phoneInvalid'
  | 'auth.phoneMode'
  | 'auth.phonePlaceholder'
  | 'auth.codeSentPhone'
  | 'auth.password'
  | 'auth.deleteAccountTitle'
  | 'auth.deleteAccountBody'
  | 'auth.deleteAccountWarning'
  | 'auth.deleteAccountSubmit'
  | 'auth.deleteAccountSuccessTitle'
  | 'auth.deleteAccountSuccessBody'
  | 'auth.deleteAccountFailed'
  | 'auth.deleteAccountBackHome'
  | 'auth.passwordMin'
  | 'auth.passwordMode'
  | 'auth.passwordPlaceholder'
  | 'auth.preferPhoneLogin'
  | 'auth.privacyPolicy'
  | 'auth.register'
  | 'auth.registerFailed'
  | 'auth.registerSubmit'
  | 'auth.registerSubtitle'
  | 'auth.requestCodeFirst'
  | 'auth.resendCode'
  | 'auth.resendInSeconds'
  | 'auth.resetCodeSent'
  | 'auth.resetFailed'
  | 'auth.resetPassword'
  | 'auth.resetSuccess'
  | 'auth.sendCode'
  | 'auth.sendFailed'
  | 'auth.termsOfService'
  | 'auth.useEmail'
  | 'auth.usePhone'
  | 'brand.ariaLabel'
  | 'brand.nameAccent'
  | 'brand.nameLeading'
  | 'common.cancel'
  | 'common.close'
  | 'common.back'
  | 'common.collapse'
  | 'common.confirm'
  | 'common.delete'
  | 'common.deleting'
  | 'common.dismiss'
  | 'common.expandFull'
  | 'common.loadFailed'
  | 'common.loading'
  | 'common.manage'
  | 'common.nextPage'
  | 'common.pageOf'
  | 'common.prevPage'
  | 'common.refreshing'
  | 'common.save'
  | 'common.saveFailed'
  | 'common.sending'
  | 'common.submitting'
  | 'common.view'
  | 'a11y.primaryNav'
  | 'a11y.closeDrawer'
  | 'a11y.removeTag'
  | 'a11y.moreActions'
  | 'sources.unnamed'
  | 'layout.countPrefix'
  | 'layout.countUnit'
  | 'status.sessionOk'
  | 'status.unreadCount'
  | 'datetime.daysAgo'
  | 'datetime.hoursAgo'
  | 'datetime.justNow'
  | 'datetime.minutesAgo'
  | 'datetime.today'
  | 'datetime.unknown'
  | 'datetime.yesterday'
  | 'feed.readerLoadFailed'
  | 'feed.readerNoSummary'
  | 'feed.readerTitle'
  | 'feed.contentRole.authoredText'
  | 'feed.contentRole.authoredWithLink'
  | 'feed.contentRole.sharedLink'
  | 'feed.contentRole.quote'
  | 'feed.contentRole.repost'
  | 'feed.contentRole.reply'
  | 'feed.contentRole.mediaOnly'
  | 'feed.showOriginal'
  | 'feed.toggleOriginalTranslation'
  | 'feed.translate'
  | 'feed.translating'
  | 'home.deployMonitor'
  | 'home.deployPlaceholder'
  | 'home.deployTagline'
  | 'home.deploySubline'
  | 'home.noMonitors'
  | 'home.snapshotPending'
  | 'home.snapshotReady'
  | 'home.suggestAiModelRelease'
  | 'home.suggestTrumpStatement'
  | 'home.suggestTitle'
  | 'home.viewDeepIntel'
  | 'home.todayClues'
  | 'home.filterAll'
  | 'home.stageNew'
  | 'home.stageJudged'
  | 'home.stageWatch'
  | 'home.focusEyebrow'
  | 'home.focusTitle'
  | 'home.focusSubtitle'
  | 'home.focusSubjectLabel'
  | 'home.focusPlaceholder'
  | 'home.focusNext'
  | 'home.focusObjectiveLabel'
  | 'home.focusObjectivePlaceholder'
  | 'home.focusBack'
  | 'home.focusStart'
  | 'home.focusStarting'
  | 'home.agentReplyLabel'
  | 'home.agentReplyPlaceholder'
  | 'home.agentSend'
  | 'home.agentConfirm'
  | 'home.agentRestart'
  | 'home.agentReadyEyebrow'
  | 'home.agentSubject'
  | 'home.agentObjective'
  | 'home.agentWatchFor'
  | 'home.agentScope'
  | 'home.agentExclusions'
  | 'home.agentFailed'
  | 'home.hengRateLimited'
  | 'home.hengTurnInProgress'
  | 'home.hengTurnTimeout'
  | 'home.focusTopicsEyebrow'
  | 'home.focusTopicsTitle'
  | 'home.focusTopicsEmpty'
  | 'home.focusUpdatesEyebrow'
  | 'home.focusUpdatesTitle'
  | 'home.focusUpdatesEmpty'
  | 'home.feedEyebrow'
  | 'home.feedTitle'
  | 'home.feedSubtitle'
  | 'home.feedSummary'
  | 'home.feedRecent'
  | 'home.feedEmptyTitle'
  | 'home.feedEmptyBody'
  | 'home.feedWatchingSummary'
  | 'home.dutyEmptyTitle'
  | 'home.dutyPatrolled'
  | 'home.dutyWatching'
  | 'home.dutyFiltered'
  | 'home.dutyQuiet'
  | 'home.topicsLabel'
  | 'home.primaryLabel'
  | 'home.secondaryLabel'
  | 'home.allLatestLabel'
  | 'home.unread'
  | 'home.tabBriefing'
  | 'home.tabSubscribed'
  | 'home.tabRecommended'
  | 'home.briefingSub'
  | 'home.briefingAxisLabel'
  | 'home.briefingAxisTitle'
  | 'home.briefingNow'
  | 'home.briefingHoursAgo'
  | 'home.briefingBadgeImportant'
  | 'home.briefingBadgeHigh'
  | 'home.briefingEvidence'
  | 'home.briefingQuiet'
  | 'home.briefingFootHint'
  | 'home.briefingFootFollowing'
  | 'home.briefingFootFollowingEmpty'
  | 'home.briefingGuestTitle'
  | 'home.briefingGuestBody'
  | 'home.recommendedEmptyTitle'
  | 'home.recommendedEmptyBody'
  | 'home.feedEnd'
  | 'home.watchNext'
  | 'home.createTopic'
  | 'home.openTopic'
  | 'home.viewEvidence'
  | 'home.progressCardHint'
  | 'home.sources'
  | 'home.evidence'
  | 'home.readingDeskEyebrow'
  | 'home.readingDeskTitle'
  | 'home.readingDeskBody'
  | 'home.followingEyebrow'
  | 'home.followingEmpty'
  | 'home.noRecentProgress'
  | 'home.situationsEyebrow'
  | 'home.situationsTitle'
  | 'home.situationsSubtitle'
  | 'home.situationsEmpty'
  | 'home.hengDockTitle'
  | 'home.hengBackHome'
  | 'home.hengDockOpen'
  | 'home.hengDockCollapse'
  | 'home.hengDockPrompt'
  | 'home.hengPanelPlaceholder'
  | 'home.hengCollapseToBall'
  | 'home.hengExpandPage'
  | 'home.hengShrinkPanel'
  | 'home.hengNewChat'
  | 'home.hengDeleteChat'
  | 'home.hengDeleteChatConfirm'
  | 'home.hengHistory'
  | 'home.hengHistoryEmpty'
  | 'home.hengHistoryActive'
  | 'home.hengHistoryCompleted'
  | 'home.hengHistoryFailed'
  | 'home.hengGreeting'
  | 'home.hengGreetingHint'
  | 'home.hengSuggest1'
  | 'home.hengSuggest2'
  | 'home.hengSuggest3'
  | 'home.hengComposerTitle'
  | 'home.hengExamples'
  | 'home.hengExamplesHint'
  | 'home.hengUsePrompt'
  | 'home.hengExample1Category'
  | 'home.hengExample1Title'
  | 'home.hengExample1Desc'
  | 'home.hengExample1Prompt'
  | 'home.hengExample2Category'
  | 'home.hengExample2Title'
  | 'home.hengExample2Desc'
  | 'home.hengExample2Prompt'
  | 'home.hengExample3Category'
  | 'home.hengExample3Title'
  | 'home.hengExample3Desc'
  | 'home.hengExample3Prompt'
  | 'home.hengExample4Category'
  | 'home.hengExample4Title'
  | 'home.hengExample4Desc'
  | 'home.hengExample4Prompt'
  | 'home.hengExample5Category'
  | 'home.hengExample5Title'
  | 'home.hengExample5Desc'
  | 'home.hengExample5Prompt'
  | 'home.hengExample6Category'
  | 'home.hengExample6Title'
  | 'home.hengExample6Desc'
  | 'home.hengExample6Prompt'
  | 'home.hengExample6Action'
  | 'home.hengAssistant'
  | 'home.hengThinking'
  | 'home.hengToolSearch'
  | 'home.hengToolFetch'
  | 'home.hengToolCorpus'
  | 'home.hengToolBind'
  | 'home.hengToolBaseline'
  | 'home.hengToolMonitor'
  | 'home.hengToolRecommend'
  | 'home.hengToolSuggestSource'
  | 'home.hengToolAsk'
  | 'home.hengToolListMonitors'
  | 'home.hengToolGetMonitor'
  | 'home.hengToolDevelopments'
  | 'home.hengToolGeneric'
  | 'home.hengToolWorking'
  | 'home.hengToolDone'
  | 'home.hengToolFailed'
  | 'home.hengPulseBound'
  | 'home.hengProcessNewTopic'
  | 'home.hengProcessCreate'
  | 'home.hengProcessSources'
  | 'home.hengProcessVerify'
  | 'home.hengProcessDone'
  | 'home.hengProcessInProgress'
  | 'home.hengProcessPending'
  | 'home.hengProcessFailed'
  | 'home.hengProcessCreateHint'
  | 'home.hengProcessSourcesHint'
  | 'home.hengProcessVerifyHint'
  | 'home.hengProcessBoundCount'
  | 'home.hengProcessSourcesFound'
  | 'home.hengProcessSeeAll'
  | 'home.hengProcessConfirming'
  | 'home.hengProcessWorking'
  | 'home.hengProcessElapsedSec'
  | 'home.hengProcessElapsedMin'
  | 'home.hengChoiceSingleHint'
  | 'home.hengChoiceMultiHint'
  | 'home.hengChoiceConfirm'
  | 'home.hengChoiceConfirmed'
  | 'home.hengProcessSteps'
  | 'home.hengProcessToggle'
  | 'home.hengSuggestMerged'
  | 'home.hengSuggestMergedOk'
  | 'home.hengSuggestMergedFail'
  | 'home.hengChoiceNext'
  | 'home.hengChoiceSkip'
  | 'home.hengChoiceSkipMessage'
  | 'home.hengChoiceOther'
  | 'home.hengChoiceOtherHint'
  | 'home.hengChoiceOtherPlaceholder'
  | 'home.hengTopicCreated'
  | 'home.hengTopicOpen'
  | 'home.hengTopicHint'
  | 'home.hengTopicHintPending'
  | 'home.hengTopicHintCatchingUp'
  | 'home.hengTopicHintEmpty'
  | 'home.hengTopicBaselineFailed'
  | 'home.hengTopicBaselineFailedHint'
  | 'home.hengTopicDeletedLabel'
  | 'home.hengTopicDeleted'
  | 'home.hengTopicDeletedHint'
  | 'home.hengLinkedTopicAbout'
  | 'home.hengLinkedTopicLead'
  | 'home.hengLinkedInputPlaceholder'
  | 'home.hengLinkedSuggestProgress'
  | 'home.hengLinkedSuggestImportant'
  | 'home.hengLinkedSuggestSources'
  | 'home.hengSessionMissing'
  | 'home.topicPreparing'
  | 'home.topicWatching'
  | 'home.topicInsufficient'
  | 'topic.statePreparing'
  | 'topic.stateCatchingUp'
  | 'topic.stateResearchOnly'
  | 'topic.stateWatching'
  | 'topic.stateInsufficient'
  | 'topic.stateFailed'
  | 'topic.stateRefreshing'
  | 'topic.updated'
  | 'topic.substantiveUpdate'
  | 'topic.patrolledAt'
  | 'topic.patrolledFiltered'
  | 'topic.noRecentUpdate'
  | 'topic.alerts'
  | 'topic.defaultDescription'
  | 'topic.watchFor'
  | 'topic.watchForDefault'
  | 'topic.coverLabel'
  | 'topic.coverMeta'
  | 'topic.share'
  | 'topic.linkCopied'
  | 'topic.shareFailed'
  | 'topic.keyChanges'
  | 'topic.sourceStatus'
  | 'topic.sourceNormal'
  | 'topic.noSources'
  | 'topic.readingEntry'
  | 'topic.readingEntryBody'
  | 'topic.sevenDays'
  | 'topic.newSignals'
  | 'topic.last24h'
  | 'topic.sources'
  | 'topic.boundSources'
  | 'topic.connectedSources'
  | 'topic.connectedSourceCount'
  | 'topic.monitorActions'
  | 'topic.heat'
  | 'topic.signalStrength'
  | 'topic.qualifiedChanges'
  | 'topic.changesEyebrow'
  | 'topic.changesTitle'
  | 'topic.evidenceForItem'
  | 'topic.evidencePick'
  | 'topic.evidenceEmpty'
  | 'topic.progressCount'
  | 'topic.openIssue'
  | 'topic.silentLine'
  | 'topic.viewAll'
  | 'topic.noChanges'
  | 'topic.unknownSource'
  | 'topic.originalLink'
  | 'topic.moreEvidence'
  | 'topic.issueFailedTitle'
  | 'topic.issueFailedBody'
  | 'home.unreadDevelopments'
  | 'home.todayCluesCount'
  | 'home.todayBoard'
  | 'home.boardMonitors'
  | 'home.boardJudged'
  | 'home.boardNoise'
  | 'home.heat'
  | 'home.clueCount'
  | 'home.recordedAt'
  | 'home.sourceLabel'
  | 'home.gatePush'
  | 'home.gateDrop'
  | 'home.gateListening'
  | 'http.invalidJson'
  | 'http.unexpectedHtml'
  | 'http.networkError'
  | 'http.requestFailed'
  | 'impersonation.banner'
  | 'impersonation.exit'
  | 'impersonation.exchanging'
  | 'impersonation.failed'
  | 'impersonation.missingCode'
  | 'layout.profileAria'
  | 'legal.effectiveDate'
  | 'legal.summaryNote'
  | 'legal.privacyBody'
  | 'legal.privacyTitle'
  | 'legal.privacyViewFull'
  | 'legal.termsBody'
  | 'legal.termsTitle'
  | 'legal.termsViewFull'
  | 'monitors.aiActive'
  | 'monitors.cardActions'
  | 'monitors.computing'
  | 'monitors.create'
  | 'monitors.createFailed'
  | 'monitors.createPlaceholder'
  | 'monitors.createProgress.stepDescribe'
  | 'monitors.createProgress.stepIndex'
  | 'monitors.createProgress.stepSave'
  | 'monitors.createProgress.stepBackfill'
  | 'monitors.createProgress.stepBootstrap'
  | 'monitors.createProgress.stepSnapshot'
  | 'monitors.createProgress.stepSources'
  | 'monitors.createProgress.stepUnderstand'
  | 'monitors.creating'
  | 'monitors.baseline.pending'
  | 'monitors.baseline.empty'
  | 'monitors.baseline.emptyHint'
  | 'monitors.baseline.limited'
  | 'monitors.baseline.limitedHint'
  | 'monitors.baseline.catchingUp'
  | 'monitors.createHint.topicMayBeNarrow'
  | 'monitors.createHint.coverageWeak'
  | 'monitors.coverage.weakEmpty'
  | 'topic.coverageWeakCta'
  | 'topic.coverageWeakDraft'
  | 'topic.askHeng'
  | 'topic.openHengFailed'
  | 'topic.openHengFailed'
  | 'monitors.initializingCollecting'
  | 'monitors.initializingIntel'
  | 'monitors.deleteAction'
  | 'monitors.deleteConfirm'
  | 'monitors.deleteFailed'
  | 'monitors.official.badge'
  | 'monitors.official.mute'
  | 'monitors.official.unmute'
  | 'monitors.official.unsubscribe'
  | 'monitors.official.unsubscribeConfirm'
  | 'monitors.official.unsubscribeFailed'
  | 'monitors.official.muteFailed'
  | 'monitors.official.muteHint'
  | 'monitors.pushOnUpdate.label'
  | 'monitors.pushOnUpdate.hint'
  | 'monitors.pushOnUpdate.saveFailed'
  | 'monitors.emailOnUpdate.label'
  | 'monitors.emailOnUpdate.hint'
  | 'monitors.emailOnUpdate.emailRequired'
  | 'monitors.emailOnUpdate.saveFailed'
  | 'monitors.notifyPolicy.label'
  | 'monitors.notifyPolicy.hint'
  | 'monitors.notifyPolicy.saveFailed'
  | 'monitors.notifyPolicy.all'
  | 'monitors.notifyPolicy.important'
  | 'monitors.notifyPolicy.off'
  | 'monitors.official.catalogTitle'
  | 'monitors.official.catalogDesc'
  | 'monitors.official.homeTitle'
  | 'monitors.official.viewAll'
  | 'monitors.official.subscribe'
  | 'monitors.official.subscribed'
  | 'monitors.official.muted'
  | 'monitors.official.open'
  | 'monitors.official.metric24h'
  | 'monitors.official.subscribeFailed'
  | 'monitors.alerts.timeline'
  | 'monitors.alerts.empty'
  | 'monitors.developments.tab'
  | 'monitors.developments.empty'
  | 'monitors.developments.emptyHint'
  | 'monitors.developments.evidenceCount'
  | 'monitors.developments.evidenceUnavailable'
  | 'monitors.developments.viewEvidence'
  | 'monitors.developments.truncatedHint'
  | 'monitors.developmentBeatsReprintHint'
  | 'monitors.backToDevelopment'
  | 'monitors.backToTopic'
  | 'monitors.developmentBeatsTitle'
  | 'monitors.developmentCloseBeats'
  | 'monitors.developmentContinuation'
  | 'monitors.developmentOpenBeats'
  | 'monitors.developmentStartedOn'
  | 'monitors.developmentUpdatedOn'
  | 'monitors.evidenceDrawerTitle'
  | 'monitors.evidenceDrawerDesc'
  | 'monitors.evidenceDrawerStateDesc'
  | 'monitors.evidenceDrawerItemIndex'
  | 'monitors.developmentDetailTitle'
  | 'monitors.developmentLatestBeat'
  | 'monitors.developmentSourcesTitle'
  | 'monitors.evidenceCountShort'
  | 'monitors.severity.low'
  | 'monitors.severity.medium'
  | 'monitors.severity.high'
  | 'monitors.severity.critical'
  | 'monitors.developmentOpenCard'
  | 'monitors.developmentSortTimeline'
  | 'monitors.developmentSortUpdated'
  | 'monitors.evidenceEmpty'
  | 'monitors.evidenceLibrary'
  | 'monitors.evidencePrimary'
  | 'monitors.heat'
  | 'monitors.heatIndex'
  | 'monitors.hours24'
  | 'monitors.intel'
  | 'monitors.topicList'
  | 'monitors.intelSubnav'
  | 'monitors.intelListFilters'
  | 'monitors.intelTabNarrative'
  | 'monitors.intelTabPulse'
  | 'monitors.viewAllDevelopments'
  | 'monitors.intelPrimaryNav'
  | 'monitors.expandDescription'
  | 'monitors.collapseDescription'
  | 'monitors.expandTags'
  | 'monitors.collapseTags'
  | 'monitors.situationSectionTitle'
  | 'monitors.statsPanelSummary'
  | 'monitors.statsPanelTitle'
  | 'monitors.switcherManageAll'
  | 'monitors.invalidId'
  | 'monitors.last7Days'
  | 'monitors.lastUpdated'
  | 'monitors.listCount'
  | 'monitors.listTitle'
  | 'monitors.loadDetailFailed'
  | 'monitors.minSimilarity'
  | 'monitors.minSimilarityAria'
  | 'monitors.minSimilarityHint'
  | 'monitors.minSimilarityOutOfUiRange'
  | 'monitors.noItems'
  | 'monitors.noTags'
  | 'monitors.tagsExpand'
  | 'monitors.tagsCollapse'
  | 'monitors.relevanceLabel'
  | 'monitors.settings'
  | 'monitors.settingsTab.match'
  | 'monitors.settingsDesc'
  | 'monitors.settingsDirtySensitivity'
  | 'monitors.settingsDirtyBoth'
  | 'monitors.settingsDirtyPrefix'
  | 'monitors.settingsDirtySensitivityShort'
  | 'monitors.settingsDirtyJudgeShort'
  | 'monitors.sensitivity.outcomeTitle'
  | 'monitors.sensitivity.outcomePass'
  | 'monitors.sensitivity.outcomeBlock'
  | 'monitors.sensitivity.sampleHigh'
  | 'monitors.sensitivity.sampleMid'
  | 'monitors.sensitivity.sampleLow'
  | 'monitors.alerts.viewDecision'
  | 'monitors.settingsSavedHint'
  | 'monitors.settingsSavedHintSensitivity'
  | 'monitors.statActiveSources'
  | 'monitors.statNew24h'
  | 'monitors.metricGateTotal'
  | 'monitors.metricWake'
  | 'monitors.metricDrop'
  | 'monitors.metricDevelopments'
  | 'monitors.statWindowTotal'
  | 'monitors.timeWindow'
  | 'monitors.timeline'
  | 'monitors.topKeywords'
  | 'monitors.topicNotMeaningful'
  | 'monitors.topicRequired'
  | 'monitors.trendTitle'
  | 'monitors.updatedAt'
  | 'monitors.window24h'
  | 'monitors.window30d'
  | 'monitors.window3d'
  | 'monitors.window7d'
  | 'nav.home'
  | 'nav.explore'
  | 'nav.create'
  | 'nav.myTopics'
  | 'explore.title'
  | 'explore.subtitle'
  | 'explore.categoryFilter'
  | 'explore.categoryAll'
  | 'explore.empty'
  | 'explore.loadFailed'
  | 'myTopics.title'
  | 'myTopics.subtitle'
  | 'myTopics.owned'
  | 'myTopics.subscribed'
  | 'myTopics.ownedEmpty'
  | 'myTopics.subscribedEmpty'
  | 'myTopics.ownedBadge'
  | 'myTopics.createWithHeng'
  | 'myTopics.browseOfficial'
  | 'myTopics.loadFailed'
  | 'myTopics.noRecentActivity'
  | 'nav.topicsEmpty'
  | 'nav.library'
  | 'nav.libraryTopics'
  | 'nav.libraryChats'
  | 'nav.hengChats'
  | 'nav.hengChatsEmpty'
  | 'nav.accountMenu'
  | 'nav.logout'
  | 'nav.guestLibraryHint'
  | 'nav.loginRegister'
  | 'nav.logoutConfirmTitle'
  | 'nav.logoutConfirmDesc'
  | 'nav.notifications'
  | 'nav.profile'
  | 'nav.appDownloadTitle'
  | 'nav.appDownloadHint'
  | 'nav.appDownloadMore'
  | 'nav.appDownloadQrAlt'
  | 'notifications.bodyWithMonitor'
  | 'notifications.backToList'
  | 'notifications.detail'
  | 'notifications.empty'
  | 'notifications.threadCount'
  | 'notifications.markAllRead'
  | 'notifications.filterRead'
  | 'notifications.filterUnread'
  | 'notifications.filterAll'
  | 'notifications.filterType'
  | 'notifications.filterTypeAll'
  | 'notifications.filterTypeCreated'
  | 'notifications.filterTypeUpdated'
  | 'notifications.groupByMonitorOn'
  | 'notifications.groupByMonitorOff'
  | 'notifications.groupCompactOn'
  | 'notifications.groupCompactOff'
  | 'notifications.moreActions'
  | 'notifications.groupUnread'
  | 'notifications.emptyFilter'
  | 'notifications.popoverTabAll'
  | 'notifications.popoverTabNew'
  | 'notifications.popoverTabUpdated'
  | 'notifications.markRead'
  | 'notifications.markReadFailed'
  | 'notifications.delete'
  | 'notifications.deleteConfirm'
  | 'notifications.deleteFailed'
  | 'notifications.openAlert'
  | 'notifications.openIntel'
  | 'notifications.alertTypeLabel'
  | 'notifications.alertQuoteLabel'
  | 'notifications.alertSummaryLabel'
  | 'notifications.openSource'
  | 'notifications.openMonitor'
  | 'notifications.operationFailed'
  | 'notifications.read'
  | 'notifications.title'
  | 'notifications.unnamedMonitor'
  | 'notifications.unread'
  | 'notifications.auditReason'
  | 'notifications.sourceLabel'
  | 'notifications.triggerItem'
  | 'notifications.monitorLabel'
  | 'notifications.alert.badge'
  | 'notifications.alert.view'
  | 'notifications.alert.dismiss'
  | 'notifications.alert.regionLabel'
  | 'profile.desktopAutostart'
  | 'profile.desktopAutostartFailed'
  | 'profile.desktopAutostartHint'
  | 'profile.desktopEyebrow'
  | 'profile.desktopHint'
  | 'profile.desktopSection'
  | 'profile.displayNamePlaceholder'
  | 'profile.email'
  | 'profile.phone'
  | 'profile.bindPhone'
  | 'profile.bindEmail'
  | 'profile.bindPhoneHint'
  | 'profile.bindEmailHint'
  | 'profile.phoneBound'
  | 'profile.emailBound'
  | 'profile.identityEyebrow'
  | 'profile.accountEyebrow'
  | 'profile.connectGroup'
  | 'profile.accountHint'
  | 'profile.accountTitle'
  | 'profile.langEn'
  | 'profile.langJa'
  | 'profile.langKo'
  | 'profile.langZhCN'
  | 'profile.language'
  | 'profile.newPassword'
  | 'profile.oldPassword'
  | 'profile.oldPasswordPlaceholder'
  | 'profile.passwordHint'
  | 'profile.passwordUpdateFailed'
  | 'profile.passwordUpdated'
  | 'profile.passwordSet'
  | 'profile.setPassword'
  | 'profile.setPasswordFailed'
  | 'profile.setPasswordHint'
  | 'profile.settingPassword'
  | 'profile.save'
  | 'profile.saved'
  | 'profile.saving'
  | 'profile.security'
  | 'profile.securityEyebrow'
  | 'profile.securityHint'
  | 'profile.subtitle'
  | 'profile.timezone'
  | 'profile.title'
  | 'profile.unsaved'
  | 'profile.updatePassword'
  | 'profile.updatingPassword'
  | 'profile.username'
  | 'workspace.retry'
  | 'workspace.empty'
  | 'workspace.expandNav'
  | 'workspace.collapseNav'
  | 'workspace.cmd.palette'
  | 'workspace.cmd.placeholder'
  | 'workspace.cmd.empty'
  | 'workspace.restoreLayout'
  | 'workspace.restoreLayoutHint'
  | 'workspace.openCommandPalette'
  | 'topic.followSimilar'
  | 'public.officialEyebrow'
  | 'public.officialTitle'
  | 'public.officialViewAll'
  | 'public.officialPrev'
  | 'public.officialNext';

export const en: Record<WebTranslationKey, string> = {
  'app.tagline': 'Signal · Context · Alerts',
  'auth.acceptTerms': 'I have read and agree to the',
  'auth.acceptTermsRequired': 'Please read and accept the Terms of Service and Privacy Policy',
  'auth.backToLogin': 'Back to sign in',
  'auth.brandDescription': 'One sentence to watch what matters — never miss a signal.',
  'auth.brandHeadlineAccent': 'Alerts when it matters.',
  'auth.brandHeadlineLine1': 'Signal over noise.',
  'auth.codeLabel': '6-digit code',
  'auth.codeSentLogin': 'Code sent to your email, valid for 15 minutes (check spam).',
  'auth.codeSentRegister': 'Code sent to your email, valid for 15 minutes (check spam).',
  'auth.confirmPassword': 'Confirm password',
  'auth.confirmPlaceholder': 'Enter again',
  'auth.conjunctionAnd': 'and',
  'auth.continueWithGoogle': 'Continue with Google',
  'auth.email': 'Email',
  'auth.emailPlaceholder': 'Enter your email address',
  'auth.emailRegisterInstead': 'Register with email',
  'auth.forgotPassword': 'Reset password',
  'auth.forgotPasswordQuestion': 'Forgot password?',
  'auth.forgotSubtitle': 'We will email a verification code, valid for 15 minutes',
  'auth.googleLoginFailed': 'Google sign-in failed',
  'auth.googleUnavailable': 'Cannot reach Google services. Check your network or use email sign-in.',
  'auth.emailAlreadyRegistered': 'This email is already registered.',
  'auth.goLogin': 'Sign in',
  'auth.hasAccount': 'Already have an account? Sign in',
  'auth.login': 'Sign in',
  'auth.loginFailed': 'Sign in failed',
  'auth.loginModeNav': 'Sign-in method',
  'auth.loginSubtitle': 'Welcome back',
  'auth.loginSubtitlePhone': 'Sign in with a mobile code. New numbers create an account.',
  'auth.dialogEyebrow': 'WELCOME TO CLUEARK',
  'auth.dialogTitle': 'Sign in to continue.',
  'auth.dialogSubtitle': 'Your topics, subscriptions and alerts stay in one workspace.',
  'auth.dialogRegisterHint': 'New here? Sign in to get started.',
  'auth.dialogKeepBrowsing': 'Keep browsing',
  'public.discoveryEyebrow': 'ClueArk · Living topic briefs',
  'public.discoveryTitle': 'Only real developments. Alerts when it actually moves.',
  'public.discoveryTitleAccent': '',
  'public.discoverySubtitle':
    'Name a topic. ClueArk watches public sources around the clock, drops restatements and noise, and keeps genuine progress on one timeline—then notifies you by push or email when it matters.',
  'public.seoTitle': 'ClueArk — Living topic briefs with alerts that matter',
  'public.seoDescription':
    'Topic monitoring that is not another feed. ClueArk watches news, RSS, and social accounts, writes only real developments into a timeline, and alerts you by push or email—with links back to original sources.',
  'public.searchPlaceholder': 'What do you want to follow? e.g. AI chip export controls, company strategy…',
  'public.searchAction': 'Create topic',
  'public.heroHint': 'News sites, RSS, and social accounts · Every development links to original evidence',
  'public.examplesEyebrow': 'Examples',
  'public.examplesTitle': 'Start with a topic like these.',
  'public.officialUpdated': '24/7 topic monitoring',
  'public.importantOnly': 'Noise filtered out',
  'public.noComplexSetup': 'Alerts only when it moves',
  'public.channelsEyebrow': 'Official topics',
  'public.channelsTitle': 'Official topics, already updating',
  'public.channelsSubtitle': 'See what a living brief looks like. Subscribe to one, or start your own in the same shape.',
  'public.channelsCount': '{{count}}',
  'public.all': 'All',
  'public.categoryPerson': 'People',
  'public.categoryCompany': 'Companies',
  'public.categoryPolicy': 'Policy',
  'public.categoryTechnology': 'Technology',
  'public.categoryBusiness': 'Business',
  'public.categoryEvent': 'Events',
  'public.categoryOther': 'Other',
  'public.episodes': '{{count}} developments',
  'public.latestDevelopment': 'Latest development',
  'public.liveUpdating': 'Updating',
  'public.sources': '{{count}} sources',
  'public.subscribe': 'Subscribe',
  'public.subscribed': 'Subscribed',
  'public.subscribeSuccess': 'Subscribed. New developments will show up in your workspace.',
  'public.subscribeFailed': 'Couldn’t subscribe. Try again in a moment.',
  'public.loginContext': 'Sign in to ClueArk',
  'public.startCreate': 'New topic',
  'public.manifestoEyebrow': 'Why ClueArk',
  'public.manifestoTitle': 'Not another feed. A living brief for what you follow.',
  'public.manifestoBody':
    'The hard part is not finding more news—it is knowing whether anything actually changed. ClueArk watches sources around the clock, holds back restatements, and keeps real developments with original evidence on one timeline.',
  'public.howEyebrow': 'How it works',
  'public.howTitle': 'Three simple steps',
  'public.howBody': 'No hand-built rules or feed lists to babysit.',
  'public.howStepOne': 'Say what you want to follow',
  'public.howStepOneBody': 'A person, company, policy, or event—or subscribe to a ready-made official topic.',
  'public.howStepTwo': 'We watch; only real changes land',
  'public.howStepTwoBody': 'Relevant media and social accounts are tracked continuously. Reposts and filler stay out; genuine progress becomes a development.',
  'public.howStepThree': 'Get alerted when it moves',
  'public.howStepThreeBody': 'Push or email when a development is written, with a direct path back to the original evidence.',
  'public.loading': 'Loading…',
  'public.empty': 'No official topics published yet.',
  'public.navLabel': 'Navigation',
  'public.navDiscover': 'Topics',
  'public.navMethod': 'How it works',
  'public.navHelp': 'Help',
  'public.themeToggle': 'Toggle theme',
  'public.openWorkspace': 'Open workspace',
  'public.navDownload': 'Download',
  'public.downloadEyebrow': 'Download',
  'public.downloadTitle': 'Web, iOS, Android, Windows, macOS',
  'public.downloadSubtitle': 'Sign in with the same account. Topics and alerts travel with you.',
  'public.downloadIosNote': 'App Store · Push alerts',
  'public.downloadAndroidNote': 'Google Play or direct APK',
  'public.downloadWindowsNote': 'Windows 10/11',
  'public.downloadMacosNote': 'Apple Silicon',
  'public.downloadAppStore': 'Download on the App Store',
  'public.downloadGooglePlay': 'Get it on Google Play',
  'public.downloadApk': 'Download APK (latest)',
  'public.downloadWindowsExe': 'Download installer (.exe)',
  'public.downloadMsi': 'MSI installer',
  'public.downloadMacosBtn': 'Download for Mac',
  'public.faqEyebrow': 'FAQ',
  'public.faqTitle': 'Frequently asked questions',
  'public.faqQ1': 'What is ClueArk?',
  'public.faqA1':
    'A living topic brief. You say what to follow; it keeps watching public sources and writes only real progress into a development timeline you can open anytime.',
  'public.faqQ2': 'How is it different from a news app or RSS reader?',
  'public.faqA2':
    'Those are feeds. ClueArk is topic-first: items pass a gate first, restatements and noise are held back, and only genuine changes become developments you can trace to original evidence.',
  'public.faqQ3': 'When do I get an alert?',
  'public.faqA3':
    'When something passes the gate and is written as a development. Choose all, important-only, or off—so it will not nag you every day.',
  'public.faqQ4': 'Which sources can it watch?',
  'public.faqA4':
    'Public RSS/Atom feeds, X, Truth Social, and more. Heng binds suitable sources from the shared pool; if none fit, it can probe and enable a new public source.',
  'public.faqQ5': 'How do I start?',
  'public.faqA5':
    'Type one sentence above, or pick “New topic”. After sign-in, Heng clarifies the scope and starts watching. Or subscribe to an official topic first to see the product in action.',
  'public.faqQ6': 'Which devices can I use?',
  'public.faqA6':
    'Web, iOS, Android, Windows, and macOS. Sign in with the same account—your topics and alerts travel with you.',
  'public.supportTitle': 'Still need help?',
  'public.supportBody': 'Questions, feedback, or a source we should add—email us and we will get back to you.',
  'auth.heroTitle': 'Most of it has\nnothing to do with you',
  'auth.heroSub': 'Mute the world.\nWhat you care about just happened.',
  'auth.newPassword': 'New password (min. 6 characters)',
  'auth.noAccount': 'Don\'t have an account? Sign up',
  'auth.orDivider': 'or',
  'auth.otpMode': 'Email code',
  'auth.phone': 'Phone',
  'auth.phoneHint': 'Unregistered numbers will create an account automatically.',
  'auth.phoneInvalid': 'Enter a valid mainland China mobile number',
  'auth.phoneMode': 'Phone',
  'auth.phonePlaceholder': '11-digit mobile number',
  'auth.codeSentPhone': 'Code sent. Valid for 5 minutes. Look for a text from 【恒创联众】.',
  'auth.password': 'Password',
  'auth.deleteAccountTitle': 'Delete account',
  'auth.deleteAccountBody': 'Enter your registered email and password to permanently delete your account and all associated data.',
  'auth.deleteAccountWarning': 'This cannot be undone. Your account, topics, sources, and notifications will be permanently deleted.',
  'auth.deleteAccountSubmit': 'Permanently delete my account',
  'auth.deleteAccountSuccessTitle': 'Account deleted',
  'auth.deleteAccountSuccessBody': 'Your account and all associated data have been permanently deleted. Thanks for using ClueArk.',
  'auth.deleteAccountFailed': 'Deletion failed. Check your email and password and try again.',
  'auth.deleteAccountBackHome': 'Back to home',
  'auth.passwordMin': 'Password (min. 6 characters)',
  'auth.passwordMode': 'Password',
  'auth.passwordPlaceholder': 'At least 6 characters',
  'auth.preferPhoneLogin': 'Prefer phone? Sign in with a mobile code — new numbers create an account.',
  'auth.privacyPolicy': 'Privacy Policy',
  'auth.register': 'Create account',
  'auth.registerFailed': 'Registration failed',
  'auth.registerSubmit': 'Sign up & sign in',
  'auth.registerSubtitle': 'Create an account and start tracking topics',
  'auth.requestCodeFirst': 'Please request an email verification code first',
  'auth.resendCode': 'Resend code',
  'auth.resendInSeconds': 'Resend in {{seconds}}s',
  'auth.resetCodeSent': 'If this email is registered, we sent a code — check your inbox (and spam).',
  'auth.resetFailed': 'Password reset failed',
  'auth.resetPassword': 'Reset password',
  'auth.resetSuccess': 'Password reset. Sign in with your new password.',
  'auth.sendCode': 'Send code',
  'auth.sendFailed': 'Failed to send code',
  'auth.termsOfService': 'Terms of Service',
  'auth.useEmail': 'Sign in with email',
  'auth.usePhone': 'Sign in with phone',
  'brand.ariaLabel': 'ClueArk',
  'brand.nameAccent': 'Ark',
  'brand.nameLeading': 'Clue',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.back': 'Back',
  'common.collapse': 'Collapse',
  'common.confirm': 'Confirm',
  'common.delete': 'Delete',
  'common.deleting': 'Deleting…',
  'common.dismiss': 'Dismiss notice',
  'common.expandFull': 'Show more',
  'common.loadFailed': 'Load failed',
  'common.loading': 'Loading…',
  'common.manage': 'Manage',
  'common.nextPage': 'Next',
  'common.pageOf': 'Page {{page}} / {{total}}',
  'common.prevPage': 'Previous',
  'common.refreshing': 'Refreshing…',
  'common.save': 'Save',
  'common.saveFailed': 'Save failed',
  'common.sending': 'Sending…',
  'common.submitting': 'Submitting…',
  'common.view': 'View',
  'a11y.primaryNav': 'Primary navigation',
  'a11y.closeDrawer': 'Close drawer',
  'a11y.removeTag': 'Remove {{item}}',
  'a11y.moreActions': 'More actions',
  'sources.unnamed': 'Source',
  'layout.countPrefix': '',
  'layout.countUnit': ' items',
  'status.sessionOk': 'SESSION OK',
  'status.unreadCount': '{{count}} UNREAD',
  'datetime.daysAgo': '{{count}} d ago',
  'datetime.hoursAgo': '{{count}} h ago',
  'datetime.justNow': 'Just now',
  'datetime.minutesAgo': '{{count}} min ago',
  'datetime.today': 'Today {{time}}',
  'datetime.unknown': 'Unknown time',
  'datetime.yesterday': 'Yesterday {{time}}',
  'feed.readerLoadFailed': 'Could not load this article.',
  'feed.readerNoSummary': 'No summary available for this item.',
  'feed.readerTitle': 'Read article',
  'feed.contentRole.authoredText': 'Original text',
  'feed.contentRole.authoredWithLink': 'Original text + link',
  'feed.contentRole.sharedLink': 'Shared link',
  'feed.contentRole.quote': 'Quote',
  'feed.contentRole.repost': 'Repost',
  'feed.contentRole.reply': 'Reply',
  'feed.contentRole.mediaOnly': 'Media',
  'feed.showOriginal': 'Show original',
  'feed.toggleOriginalTranslation': 'Original / translation',
  'feed.translate': 'Translate',
  'feed.translating': 'Translating…',
  'home.deployMonitor': 'Deploy',
  'home.deployPlaceholder': 'Org, event, or trend to monitor…',
  'home.deployTagline': 'Deploy a monitor from one sentence',
  'home.deploySubline': 'Create your own, or subscribe to official picks.',
  'home.noMonitors': 'No monitors yet',
  'home.snapshotPending': 'Preparing',
  'home.snapshotReady': 'Ready',
  'home.suggestAiModelRelease': 'Latest AI model releases',
  'home.suggestTrumpStatement': 'Trump\'s latest statements',
  'home.suggestTitle': 'Trending picks',
  'home.viewDeepIntel': 'Deep intelligence',
  'home.todayClues': "Today's clues",
  'home.filterAll': 'All',
  'home.stageNew': 'New clue',
  'home.stageJudged': 'Judged',
  'home.stageWatch': 'Watching',
  'home.focusEyebrow': 'ClueArk / Follow what matters',
  'home.focusTitle': 'Start following one important thing.',
  'home.focusSubtitle': 'Tell us what you care about. We will help define the goal, find the first evidence, and turn it into a living topic.',
  'home.focusSubjectLabel': 'What do you want to follow?',
  'home.focusPlaceholder': 'A company, policy, technology, event…',
  'home.focusNext': 'Continue',
  'home.focusObjectiveLabel': 'Why does this matter to you?',
  'home.focusObjectivePlaceholder': 'What change, result, risk, or signal do you want to notice?',
  'home.focusBack': 'Back',
  'home.focusStart': 'Start following',
  'home.focusStarting': 'Setting it up…',
  'home.agentReplyLabel': 'Tell me a little more',
  'home.agentReplyPlaceholder': 'Add the subject, what to watch, or a boundary…',
  'home.agentSend': 'Send',
  'home.agentConfirm': 'Create this topic',
  'home.agentRestart': 'Start over',
  'home.agentReadyEyebrow': 'Monitor contract',
  'home.agentSubject': 'Title',
  'home.agentObjective': 'Judgment criteria',
  'home.agentWatchFor': 'Entities',
  'home.agentScope': 'Focus',
  'home.agentExclusions': 'Exclude',
  'home.agentFailed': 'The creation assistant is unavailable. Please try again.',
  'home.hengRateLimited': 'The model provider hit its rate limit. Wait a moment and send again.',
  'home.hengTurnInProgress': 'The previous turn is still running. Wait a moment before sending again.',
  'home.hengTurnTimeout': 'This turn took too long. Refresh the chat to check the result, or try again.',
  'home.focusTopicsEyebrow': 'Your topics',
  'home.focusTopicsTitle': 'What you follow',
  'home.focusTopicsEmpty': 'Your first topic will appear here.',
  'home.focusUpdatesEyebrow': 'Recent changes',
  'home.focusUpdatesTitle': 'What changed recently',
  'home.focusUpdatesEmpty': 'No updates yet. Start following something to begin.',
  'home.feedEyebrow': 'Your reading desk',
  'home.feedTitle': "Today's briefing",
  'home.feedSubtitle': 'Start with what matters, then browse the latest updates.',
  'home.feedSummary': '{{total}} recent updates, {{unread}} since you last checked',
  'home.feedRecent': 'Latest first',
  'home.feedEmptyTitle': 'No developments yet',
  'home.feedEmptyBody': 'Create or subscribe to a topic — meaningful changes will show up here.',
  'home.feedWatchingSummary': 'Watching {{count}} topics. No new developments in this window.',
  'home.dutyEmptyTitle': 'No new developments in this window',
  'home.dutyPatrolled': 'Last checked {{time}}',
  'home.dutyWatching': 'Watching {{count}} topics · {{sources}} sources',
  'home.dutyFiltered': 'Filtered {{count}}',
  'home.dutyQuiet': 'Nothing new relevant yet',
  'home.topicsLabel': 'Watching',
  'home.primaryLabel': 'Primary',
  'home.secondaryLabel': 'Also watch',
  'home.allLatestLabel': 'All latest',
  'home.unread': 'Unread',
  'home.tabBriefing': 'Today',
  'home.tabSubscribed': 'Following',
  'home.tabRecommended': 'Picks',
  'home.briefingSub':
    'Last {{hours}}h · {{pulses}} pulses · {{active}} topics active · {{time}}',
  'home.briefingAxisLabel': 'Rolling window timeline',
  'home.briefingAxisTitle': 'Today',
  'home.briefingNow': 'Now',
  'home.briefingHoursAgo': '-{{hours}}h',
  'home.briefingBadgeImportant': 'Critical',
  'home.briefingBadgeHigh': 'High',
  'home.briefingEvidence': '{{count}} evidence',
  'home.briefingQuiet': 'On watch, no new developments: {{names}}',
  'home.briefingFootHint': 'When today is quiet, read the full stream under Following.',
  'home.briefingFootFollowing': 'Read {{count}} in Following →',
  'home.briefingFootFollowingEmpty': 'See recent updates in Following →',
  'home.briefingGuestTitle': 'Sign in to see today’s scan',
  'home.briefingGuestBody':
    'Today’s cross-topic scan lands here after you sign in—or browse Picks first.',
  'home.recommendedEmptyTitle': 'No curated developments yet',
  'home.recommendedEmptyBody':
    'Only updates from official topics you have not subscribed to appear here. Followed topics stay under Following.',
  'home.feedEnd': 'You’re all caught up',
  'home.watchNext': 'Watch next',
  'home.createTopic': 'Create a topic',
  'home.openTopic': 'Open topic',
  'home.viewEvidence': 'View evidence',
  'home.progressCardHint': 'Progress is assembled from multiple public sources.',
  'home.sources': 'sources',
  'home.evidence': 'evidence',
  'home.readingDeskEyebrow': 'Your reading desk',
  'home.readingDeskTitle': 'What you follow',
  'home.readingDeskBody': 'Topics are the entry point. Heng keeps collecting meaningful changes while you read.',
  'home.followingEyebrow': 'Recently followed',
  'home.followingEmpty': 'Your first topic will appear here.',
  'home.noRecentProgress': 'No recent progress',
  'home.situationsEyebrow': 'Heng / Progress summaries',
  'home.situationsTitle': 'Latest progress summaries',
  'home.situationsSubtitle': 'What changed across the topics you follow.',
  'home.situationsEmpty': 'No progress summaries yet. Start a chat with Heng to follow something.',
  'home.hengDockTitle': 'Talk with Heng',
  'home.hengBackHome': 'Back to workspace',
  'home.hengDockOpen': 'Open Heng chat',
  'home.hengDockCollapse': 'Collapse Heng chat',
  'home.hengDockPrompt': 'Tell Heng what you want to follow',
  'home.hengPanelPlaceholder': 'Message…',
  'home.hengCollapseToBall': 'Collapse to the floating button',
  'home.hengExpandPage': 'Expand to full page',
  'home.hengShrinkPanel': 'Back to chat window',
  'home.hengNewChat': 'New chat',
  'home.hengDeleteChat': 'Delete chat',
  'home.hengDeleteChatConfirm': 'It will disappear from the sidebar. Linked topics are not deleted.',
  'home.hengHistory': 'Chat history',
  'home.hengHistoryEmpty': 'No past chats yet.',
  'home.hengHistoryActive': 'In progress',
  'home.hengHistoryCompleted': 'Done',
  'home.hengHistoryFailed': 'Failed',
  'home.hengGreeting': 'Hi, I am Heng.',
  'home.hengGreetingHint': 'Tell me one thing you care about. I will clarify the scope and set up a living topic.',
  'home.hengSuggest1': 'Help me start following a company or policy that matters',
  'home.hengSuggest2': 'I want to watch a technology trend — help me define the scope',
  'home.hengSuggest3': 'Suggest what kind of topic is worth continuous monitoring',
  'home.hengComposerTitle': 'What do you want to follow today?',
  'home.hengExamples': 'Try saying it like this',
  'home.hengExamplesHint': 'Examples only — say it in your own words in the box',
  'home.hengUsePrompt': 'Use this prompt',
  'home.hengExample1Category': 'Field',
  'home.hengExample1Title': 'AI field signals',
  'home.hengExample1Desc': 'Only major model releases, company moves, and regulatory changes. Merged, never repeated.',
  'home.hengExample1Prompt': 'Track AI field signals: only major model releases, company moves, and regulatory changes. Merge duplicates, no repeats.',
  'home.hengExample2Category': 'Company',
  'home.hengExample2Title': "NVIDIA's hard news",
  'home.hengExample2Desc': 'Tell me about new products, earnings, and executive statements—skip stock moves and generic takes.',
  'home.hengExample2Prompt': "Follow NVIDIA's hard news: new products, earnings, and executive statements; skip stock moves and generic commentary.",
  'home.hengExample3Category': 'Policy',
  'home.hengExample3Title': 'Where the EU AI Act stands',
  'home.hengExample3Desc': 'Track official texts, implementing rules, and enforcement—less second-hand commentary.',
  'home.hengExample3Prompt': 'Follow where the EU AI Act stands: official texts, implementing rules, and enforcement moves; less second-hand commentary.',
  'home.hengExample4Category': 'Technology',
  'home.hengExample4Title': 'New AI model releases',
  'home.hengExample4Desc': 'Ping me when a major model ships; skip benchmark chatter and hype.',
  'home.hengExample4Prompt': 'Follow new AI model releases: catch major launches; skip benchmark chatter and hype.',
  'home.hengExample5Category': 'Person',
  'home.hengExample5Title': 'What Trump says himself',
  'home.hengExample5Desc': 'Only his own public remarks and official positions—no second-hand quotes or commentary.',
  'home.hengExample5Prompt': 'Follow what Trump says himself: only his public remarks and official positions, not second-hand quotes or commentary.',
  'home.hengExample6Category': 'Ask Heng',
  'home.hengExample6Title': 'Not sure yet?',
  'home.hengExample6Desc': 'Get a few directions worth following, then narrow it down together.',
  'home.hengExample6Prompt': 'What is actually worth following over time? Give me a few directions I could keep.',
  'home.hengExample6Action': 'Ask Heng',
  'home.hengAssistant': 'Heng',
  'home.hengThinking': 'Thinking',
  'home.hengToolSearch': 'Searching the web',
  'home.hengToolFetch': 'Opening a page',
  'home.hengToolCorpus': 'Searching saved material',
  'home.hengToolBind': 'Binding sources',
  'home.hengToolBaseline': 'Sorting about the last 90 days',
  'home.hengToolMonitor': 'Creating the topic',
  'home.hengToolRecommend': 'Recommending sources',
  'home.hengToolSuggestSource': 'Suggesting a source',
  'home.hengToolAsk': 'Asking you to choose',
  'home.hengToolListMonitors': 'Listing your topics',
  'home.hengToolGetMonitor': 'Loading topic details',
  'home.hengToolDevelopments': 'Checking recent developments',
  'home.hengToolGeneric': 'Working',
  'home.hengToolWorking': '{{action}}',
  'home.hengToolDone': 'Done · {{action}}',
  'home.hengToolFailed': 'Could not finish · {{action}}',
  'home.hengPulseBound': 'Bound {{count}} sources',
  'home.hengProcessNewTopic': 'New topic',
  'home.hengProcessCreate': 'Creating the topic',
  'home.hengProcessSources': 'Finding trusted sources',
  'home.hengProcessVerify': 'Checking online',
  'home.hengProcessDone': 'Done',
  'home.hengProcessInProgress': 'In progress',
  'home.hengProcessPending': 'Waiting',
  'home.hengProcessFailed': 'Failed',
  'home.hengProcessCreateHint': 'Setting up the topic workspace',
  'home.hengProcessSourcesHint': 'Looking for sites and feeds worth following',
  'home.hengProcessVerifyHint': 'Cross-checking recent coverage and sorting about the last 90 days',
  'home.hengProcessBoundCount': 'Bound {{count}}',
  'home.hengProcessSourcesFound': '{{count}} sources found',
  'home.hengProcessSeeAll': 'See all',
  'home.hengProcessConfirming': 'Confirming',
  'home.hengProcessWorking': 'Working…',
  'home.hengProcessElapsedSec': '{{count}}s',
  'home.hengProcessElapsedMin': '{{minutes}}m {{seconds}}s',
  'home.hengChoiceSingleHint': 'Single choice · pick one, then continue',
  'home.hengChoiceMultiHint': 'Multiple choice · pick any, then continue',
  'home.hengChoiceConfirm': 'Continue with this',
  'home.hengChoiceConfirmed': 'Confirmed',
  'home.hengProcessSteps': 'Process · {{count}} steps',
  'home.hengProcessToggle': 'Show or hide process steps',
  'home.hengSuggestMerged': 'Accepted {{ok}} · skipped {{fail}}',
  'home.hengSuggestMergedOk': 'Accepted {{ok}}',
  'home.hengSuggestMergedFail': 'Skipped {{fail}}',
  'home.hengChoiceNext': 'Next',
  'home.hengChoiceSkip': 'Skip',
  'home.hengChoiceSkipMessage': 'Skip for now — continue with your defaults.',
  'home.hengChoiceOther': 'Other',
  'home.hengChoiceOtherHint': 'Type your own answer',
  'home.hengChoiceOtherPlaceholder': 'Write it in your own words',
  'home.hengTopicCreated': 'Topic ready',
  'home.hengTopicOpen': 'Open topic',
  'home.hengTopicHint': 'Developments from about the last 90 days are in.',
  'home.hengTopicHintPending': 'Sorting items already in the library from about the last 90 days.',
  'home.hengTopicHintCatchingUp': 'Syncing recent posts from newly connected sources — timeline will fill in automatically.',
  'home.hengTopicHintEmpty': 'Nothing in about the last 90 days matched. New items will become developments.',
  'home.hengTopicBaselineFailed': 'Sorting did not finish',
  'home.hengTopicBaselineFailedHint': 'About the last 90 days were not sorted. You can still open the topic; new items will become developments.',
  'home.hengTopicDeletedLabel': 'Linked topic',
  'home.hengTopicDeleted': 'This topic was deleted',
  'home.hengTopicDeletedHint': 'Chat is kept. Ask Heng to recreate if you want.',
  'home.hengLinkedTopicAbout': '{{title}}',
  'home.hengLinkedTopicLead': 'Ask about this topic, or pick a starter below.',
  'home.hengLinkedInputPlaceholder': 'Ask a follow-up…',
  'home.hengLinkedSuggestProgress': 'What are the latest developments on this topic?',
  'home.hengLinkedSuggestImportant': 'Any changes here worth special attention?',
  'home.hengLinkedSuggestSources': 'What sources would you add next for this topic?',
  'home.hengSessionMissing': 'This chat could not be found.',
  'home.topicPreparing': 'Sorting about the last 90 days',
  'home.topicWatching': 'Following for important changes',
  'home.topicInsufficient': 'No matching items in about the last 90 days',
  'topic.statePreparing': 'Sorting about the last 90 days',
  'topic.stateCatchingUp': 'Syncing newly connected sources',
  'topic.stateResearchOnly': 'Reading only for now',
  'topic.stateWatching': 'Following important changes',
  'topic.stateInsufficient': 'No matching items in about the last 90 days',
  'topic.stateFailed': 'This issue needs another try',
  'topic.stateRefreshing': 'Updating this issue',
  'topic.updated': 'Updated {{time}}',
  'topic.substantiveUpdate': 'Updated',
  'topic.patrolledAt': 'Checked {{time}}',
  'topic.patrolledFiltered': 'Checked {{time}} · filtered {{count}}',
  'topic.noRecentUpdate': 'No recent update',
  'topic.alerts': 'Alerts',
  'topic.defaultDescription': 'A focused topic you can return to as the story changes.',
  'topic.watchFor': 'Watch for',
  'topic.watchForDefault': 'Meaningful changes related to this topic.',
  'topic.coverLabel': 'Topic cover',
  'topic.coverMeta': 'Public sources updated continuously',
  'topic.share': 'Share',
  'topic.linkCopied': 'Link copied',
  'topic.shareFailed': 'Could not share',
  'topic.keyChanges': 'Key changes',
  'topic.sourceStatus': 'Source status',
  'topic.sourceNormal': 'Normal',
  'topic.noSources': 'Source details will appear as evidence arrives.',
  'topic.readingEntry': 'Reading entry',
  'topic.readingEntryBody': 'Open each development to inspect its evidence and decision trail.',
  'topic.sevenDays': 'Last 7 days',
  'topic.newSignals': 'New signals',
  'topic.last24h': 'Last 24 hours',
  'topic.sources': 'Sources',
  'topic.boundSources': 'Bound sources',
  'topic.connectedSources': 'Bound sources',
  'topic.connectedSourceCount': '{{count}} sources connected',
  'topic.monitorActions': 'Topic options',
  'topic.heat': 'Heat',
  'topic.signalStrength': 'Signal strength',
  'topic.qualifiedChanges': 'Qualified changes',
  'topic.changesEyebrow': 'What changed',
  'topic.changesTitle': 'Recent developments',
  'topic.evidenceForItem': 'Evidence for this item',
  'topic.evidencePick': 'Select a development to see the articles behind it.',
  'topic.evidenceEmpty': 'No source articles for this item.',
  'topic.progressCount': '{{count}} developments',
  'topic.openIssue': 'Read this issue',
  'topic.silentLine': 'No new developments · {{cadence}}',
  'topic.viewAll': 'View all',
  'topic.noChanges': 'No qualified changes yet. The topic will become clearer as evidence arrives.',
  'topic.unknownSource': 'Source',
  'topic.originalLink': 'Original',
  'topic.moreEvidence': '{{count}} more',
  'topic.issueFailedTitle': 'The first issue could not be completed',
  'topic.issueFailedBody': 'The monitor is still saved. Adjust the focus or try the research again after the source pool changes.',
  'home.unreadDevelopments': '{{count}} unread',
  'home.todayCluesCount': '{{count}} clues today',
  'home.todayBoard': "Today's board",
  'home.boardMonitors': 'Monitors',
  'home.boardJudged': 'Judged today',
  'home.boardNoise': 'Filtered',
  'home.heat': 'Heat',
  'home.clueCount': '{{count}} clues',
  'home.recordedAt': 'Recorded',
  'home.sourceLabel': 'Source',
  'home.gatePush': 'Push',
  'home.gateDrop': 'Quiet',
  'home.gateListening': 'Listening',
  'http.invalidJson': 'Invalid response',
  'http.unexpectedHtml': 'Could not reach the API server. Check your network or API URL settings.',
  'http.networkError': 'Network error',
  'http.requestFailed': 'Request failed',
  'impersonation.banner': 'Viewing as {{email}} — independent admin session, their login is unchanged',
  'impersonation.exit': 'End session',
  'impersonation.exchanging': 'Opening this user’s workspace…',
  'impersonation.failed': 'This link is invalid or expired',
  'impersonation.missingCode': 'Missing exchange code',
  'layout.profileAria': 'Settings',
  'legal.effectiveDate': 'Effective date: 2026-06-02',
  'legal.summaryNote':
    'This page is a summary. The full binding text is on clueark.com.',
  'legal.privacyTitle': 'Privacy Policy',
  'legal.privacyBody':
    'We collect and use information only as needed to provide the service—including account details, device and network data, push identifiers, and monitors, sources, and settings you configure. We use this for account security, alerts, troubleshooting, and service improvement. We do not sell your personal information and share it only with necessary providers or when required by law.',
  'legal.privacyViewFull': 'View full Privacy Policy',
  'legal.termsTitle': 'Terms of Service',
  'legal.termsBody':
    'By using ClueArk, you agree to these Terms and the Privacy Policy. We provide aggregation, monitoring, and alerts based on public sources. You must use the service lawfully, keep your account secure, and must not attack, abuse, or infringe others’ rights. Third-party content remains owned by its rights holders. To the extent permitted by law, we are not liable for interruptions caused by networks, third parties, or force majeure.',
  'legal.termsViewFull': 'View full Terms of Service',
  'monitors.aiActive': 'AI monitoring',
  'monitors.cardActions': 'Monitor actions',
  'monitors.evidenceEmpty': 'No evidence yet',
  'monitors.evidencePrimary': 'Primary',
  'monitors.computing': 'Computing…',
  'monitors.create': 'Create',
  'monitors.createFailed': 'Failed to create monitor',
  'monitors.createPlaceholder': 'Topic to monitor…',
  'monitors.createProgress.stepDescribe': 'Generating description & keywords',
  'monitors.createProgress.stepIndex': 'Building semantic index',
  'monitors.createProgress.stepSave': 'Saving configuration',
  'monitors.createProgress.stepBackfill': 'Batch backfilling baseline evidence',
  'monitors.createProgress.stepBootstrap': 'Batch extracting baseline developments',
  'monitors.createProgress.stepSnapshot': 'Generating intelligence snapshot',
  'monitors.createProgress.stepSources': 'Matching sources',
  'monitors.createProgress.stepUnderstand': 'Understanding your topic',
  'monitors.creating': 'Backfilling historical baseline…',
  'monitors.baseline.pending': 'Backfilling historical baseline…',
  'monitors.baseline.empty': 'Baseline scan complete — no sufficiently relevant historical developments',
  'monitors.baseline.emptyHint':
    'New relevant items will continue to be extracted after creation; try refreshing later.',
  'monitors.baseline.limited': 'Historical baseline has not caught up to the latest yet',
  'monitors.baseline.limitedHint':
    'What you see is the backfilled history, not the current full picture. Newer developments are still filling in.',
  'monitors.baseline.catchingUp':
    'These developments are a historical backfill and are not yet current. The list will keep updating as catch-up finishes.',
  'monitors.createHint.topicMayBeNarrow':
    'Our source pool has carried little recent coverage of this topic. It may be too narrow or too new — consider broadening the description or adding sources you follow.',
  'monitors.createHint.coverageWeak':
    'Source coverage is still weak — no strong first-hand feed yet. Open Heng and paste an official notice list, RSS, or account URL to improve it.',
  'monitors.coverage.weakEmpty':
    'No developments yet, and source coverage is weak. Add a first-hand official source via Heng rather than waiting on thin reference feeds.',
  'topic.coverageWeakCta': 'Open Heng to add sources',
  'topic.coverageWeakDraft':
    'Please add a first-hand official source for this topic (notice list / RSS / account URL):',
  'topic.askHeng': 'Ask Heng',
  'topic.openHengFailed': 'Could not open Heng for this topic.',
  'monitors.initializingCollecting': 'Collecting intelligence…',
  'monitors.initializingIntel':
    'Matching sources and backfilling a historical baseline. The first developments are not the latest — newer items will fill in over time.',
  'monitors.deleteAction': 'Delete this topic',
  'monitors.deleteConfirm': 'Delete monitor "{{title}}"? This cannot be undone.',
  'monitors.deleteFailed': 'Failed to delete',
  'monitors.official.badge': 'Featured',
  'monitors.official.mute': 'Mute alerts',
  'monitors.official.unmute': 'Unmute alerts',
  'monitors.official.unsubscribe': 'Unsubscribe',
  'monitors.official.unsubscribeConfirm': 'Unsubscribe from official monitor "{{title}}"?',
  'monitors.official.unsubscribeFailed': 'Failed to unsubscribe',
  'monitors.official.muteFailed': 'Failed to update mute',
  'monitors.official.muteHint': 'Mute stops both in-app alerts and lock-screen push.',
  'monitors.pushOnUpdate.label': 'Also push when a development is updated',
  'monitors.pushOnUpdate.hint':
    'Small additions stay quiet. Turn this on to be notified when a development is rewritten. Major changes already notify you.',
  'monitors.pushOnUpdate.saveFailed': 'Failed to update push preference',
  'monitors.emailOnUpdate.label': 'Email alerts',
  'monitors.emailOnUpdate.hint': 'Instant email when there is progress',
  'monitors.emailOnUpdate.emailRequired': 'Link an email in Settings before turning this on.',
  'monitors.emailOnUpdate.saveFailed': 'Failed to update email preference',
  'monitors.notifyPolicy.label': 'Alert policy',
  'monitors.notifyPolicy.hint': 'When there is a new development, decide whether to interrupt you.',
  'monitors.notifyPolicy.saveFailed': 'Failed to update alert policy',
  'monitors.notifyPolicy.all': 'All',
  'monitors.notifyPolicy.important': 'Important',
  'monitors.notifyPolicy.off': 'Off',
  'monitors.official.catalogTitle': 'Hot topics',
  'monitors.official.catalogDesc': 'Subscribe to featured topics — shared pipeline, your alerts.',
  'monitors.official.homeTitle': 'Hot picks · subscribe & go',
  'monitors.official.viewAll': 'View all',
  'monitors.official.subscribe': 'Subscribe',
  'monitors.official.subscribed': 'Subscribed',
  'monitors.official.muted': 'Muted',
  'monitors.official.open': 'Open',
  'monitors.official.metric24h': '24h {{count}}',
  'monitors.official.subscribeFailed': 'Failed to subscribe',
  'monitors.alerts.timeline': 'Alerts',
  'monitors.alerts.empty': 'No alerts yet',
  'monitors.developments.tab': 'Developments',
  'monitors.developments.empty': 'No developments yet',
  'monitors.developments.emptyHint':
    'On create we first backfill a historical baseline, then catch up to the latest; more arrive as new matching clues appear.',
  'monitors.developments.evidenceCount': '{{count}} sources',
  'monitors.developments.evidenceUnavailable': 'Source unavailable',
  'monitors.developments.viewEvidence': 'View',
  'monitors.developments.truncatedHint': 'Showing part of {{total}} developments',
  'monitors.developmentUpdatedOn': 'Updated {{day}}',
  'monitors.developmentContinuation': '{{day}} {{time}} follow-up',
  'monitors.developmentStartedOn': 'Started {{date}}',
  'monitors.backToDevelopment': 'Back to development',
  'monitors.backToTopic': 'Back to topic',
  'monitors.developmentBeatsTitle': 'Revisions',
  'monitors.developmentBeatsReprintHint': '{{count}} more sources are evidence only',
  'monitors.developmentOpenBeats': 'Show updates',
  'monitors.developmentCloseBeats': 'Hide updates',
  'monitors.evidenceDrawerTitle': 'Sources',
  'monitors.evidenceDrawerDesc': '{{count}} original reports backing this development',
  'monitors.evidenceDrawerStateDesc': '{{count}} items · {{title}}',
  'monitors.evidenceDrawerItemIndex': '#{{index}}',
  'monitors.developmentDetailTitle': 'Development',
  'monitors.developmentLatestBeat': '{{time}} · {{title}}',
  'monitors.developmentSourcesTitle': 'Evidence for this development',
  'monitors.evidenceCountShort': '{{count}} evidence items',
  'monitors.severity.low': 'Low',
  'monitors.severity.medium': 'Medium',
  'monitors.severity.high': 'High',
  'monitors.severity.critical': 'Critical',
  'monitors.developmentOpenCard': 'Open development',
  'monitors.developmentSortTimeline': 'Chronicle',
  'monitors.developmentSortUpdated': 'Latest',
  'monitors.evidenceLibrary': 'Evidence',
  'monitors.heat': 'Heat',
  'monitors.heatIndex': 'Heat Index',
  'monitors.hours24': '(24h)',
  'monitors.intel': 'Open topic',
  'monitors.topicList': 'Topics',
  'monitors.intelSubnav': 'Intelligence tools',
  'monitors.intelListFilters': 'List filters',
  'monitors.intelTabNarrative': 'Event narrative',
  'monitors.intelTabPulse': 'Recent activity',
  'monitors.viewAllDevelopments': 'View all developments',
  'monitors.intelPrimaryNav': 'Monitor actions',
  'monitors.expandDescription': 'Show description',
  'monitors.collapseDescription': 'Hide description',
  'monitors.expandTags': 'Tags · {{count}}',
  'monitors.collapseTags': 'Hide tags',
  'monitors.situationSectionTitle': 'Recent activity',
  'monitors.statsPanelSummary': 'Heat {{heat}} · 24h +{{n24}}',
  'monitors.statsPanelTitle': 'Trend & heat',
  'monitors.switcherManageAll': 'All monitors ({{count}})',
  'monitors.invalidId': 'Invalid monitor ID',
  'monitors.last7Days': 'Last 7 days',
  'monitors.lastUpdated': 'Last updated {{time}}',
  'monitors.listCount': '{{count}} total',
  'monitors.listTitle': 'Monitor list',
  'monitors.loadDetailFailed': 'Failed to load monitor details',
  'monitors.minSimilarity': 'Match sensitivity',
  'monitors.minSimilarityAria': 'Match sensitivity',
  'monitors.minSimilarityHint': 'Higher: more precise, fewer items. Lower: more items, possibly noisier.',
  'monitors.minSimilarityOutOfUiRange':
    'Stored value is {{score}} (outside the slider range 30–80). Drag the slider or pick a preset to change it; until then the saved threshold still applies.',
  'monitors.sensitivity.outcomeTitle': 'Preview vs current threshold',
  'monitors.sensitivity.outcomePass': 'Would match',
  'monitors.sensitivity.outcomeBlock': 'Would be blocked',
  'monitors.sensitivity.sampleHigh': 'Official update from the subject',
  'monitors.sensitivity.sampleMid': 'Related industry roundup',
  'monitors.sensitivity.sampleLow': 'Keyword mentioned in passing',
  'monitors.noItems': 'No matching items. Wait for ingestion or adjust sources and similarity.',
  'monitors.noTags': 'No tag data',
  'monitors.tagsExpand': 'Show all {{count}} tags',
  'monitors.tagsCollapse': 'Show less',
  'monitors.relevanceLabel': 'Relevance {{score}}',
  'monitors.settings': 'Settings',
  'monitors.settingsTab.match': 'Judgment criteria',
  'monitors.settingsDesc': 'Adjust alert policy.',
  'monitors.settingsDirtySensitivity': 'Unsaved · match relevance {{score}}',
  'monitors.settingsDirtyBoth': 'Unsaved · focus area & match relevance {{score}}',
  'monitors.settingsDirtyPrefix': 'Unsaved · {{changes}}',
  'monitors.settingsDirtySensitivityShort': 'relevance {{score}}',
  'monitors.settingsDirtyJudgeShort': 'Judgment criteria',
  'monitors.alerts.viewDecision': 'View decision',
  'monitors.settingsSavedHint': 'Saved',
  'monitors.settingsSavedHintSensitivity': 'Saved',
  'monitors.statActiveSources': 'Active sources',
  'monitors.statNew24h': '24H new',
  'monitors.metricGateTotal': 'Reviewed',
  'monitors.metricWake': 'Live',
  'monitors.metricDrop': 'Quieted',
  'monitors.metricDevelopments': 'Developments',
  'monitors.statWindowTotal': 'In window',
  'monitors.timeWindow': 'Time window',
  'monitors.timeline': 'Timeline',
  'monitors.topKeywords': 'Monitor entities / keywords',
  'monitors.topicNotMeaningful': 'Please enter a meaningful monitor topic, such as an industry, company, policy, or event',
  'monitors.topicRequired': 'Please enter a monitor topic',
  'monitors.trendTitle': 'Trend & heat',
  'monitors.updatedAt': 'Updated {{time}}',
  'monitors.window24h': '24h',
  'monitors.window30d': '30 days',
  'monitors.window3d': '3 days',
  'monitors.window7d': '7 days',
  'nav.home': 'Home',
  'nav.explore': 'Discover',
  'nav.create': 'Create',
  'nav.myTopics': 'My topics',
  'explore.title': 'Discover',
  'explore.subtitle': 'Official topics you can subscribe to in one tap.',
  'explore.categoryFilter': 'Categories',
  'explore.categoryAll': 'All',
  'explore.empty': 'No official topics in this category yet.',
  'explore.loadFailed': 'Could not load the official catalog.',
  'myTopics.title': 'My topics',
  'myTopics.subtitle': 'Topics you created and official ones you follow.',
  'myTopics.owned': 'Created by me',
  'myTopics.subscribed': 'Subscribed',
  'myTopics.ownedEmpty': 'No topics of your own yet.',
  'myTopics.subscribedEmpty': 'No official subscriptions yet.',
  'myTopics.ownedBadge': 'Yours',
  'myTopics.createWithHeng': 'Create with Heng',
  'myTopics.browseOfficial': 'Browse official topics',
  'myTopics.loadFailed': 'Could not load your topics.',
  'myTopics.noRecentActivity': 'No updates in 24h',
  'nav.topicsEmpty': 'No topics yet — create one with Heng',
  'nav.library': 'Topics and chats',
  'nav.libraryTopics': 'Topics',
  'nav.libraryChats': 'Chats',
  'nav.hengChats': 'Heng',
  'nav.hengChatsEmpty': 'No chats yet — tap Create above',
  'nav.accountMenu': 'Account menu',
  'nav.logout': 'Log out',
  'nav.guestLibraryHint': 'Sign in to see your topics and Heng chats.',
  'nav.loginRegister': 'Sign in / Sign up',
  'nav.logoutConfirmTitle': 'Log out?',
  'nav.logoutConfirmDesc': 'You will need to sign in again to continue.',
  'nav.notifications': 'Alerts',
  'nav.profile': 'Settings',
  'nav.appDownloadTitle': 'Get the mobile app',
  'nav.appDownloadHint': 'Scan to open the download page',
  'nav.appDownloadMore': 'All platforms',
  'nav.appDownloadQrAlt': 'QR code for ClueArk mobile download',
  'notifications.bodyWithMonitor': 'Monitor “{{monitor}}”: {{detail}}',
  'notifications.backToList': 'Back to notifications',
  'notifications.detail': 'Notification detail',
  'notifications.empty': 'No notifications yet',
  'notifications.threadCount': '{{count}} updates',
  'notifications.markAllRead': 'Mark all read',
  'notifications.filterRead': 'Read filter',
  'notifications.filterUnread': 'Unread',
  'notifications.filterAll': 'All',
  'notifications.filterType': 'Type filter',
  'notifications.filterTypeAll': 'All types',
  'notifications.filterTypeCreated': 'New developments',
  'notifications.filterTypeUpdated': 'Updates',
  'notifications.groupByMonitorOn': 'Grouped by topic',
  'notifications.groupByMonitorOff': 'Flat list',
  'notifications.groupCompactOn': 'Group',
  'notifications.groupCompactOff': 'Timeline',
  'notifications.moreActions': 'More',
  'notifications.groupUnread': '{{count}} unread',
  'notifications.emptyFilter': 'Nothing in this filter',
  'notifications.popoverTabAll': 'All',
  'notifications.popoverTabNew': 'New',
  'notifications.popoverTabUpdated': 'Updates',
  'notifications.markRead': 'Mark read',
  'notifications.markReadFailed': 'Failed to mark as read',
  'notifications.delete': 'Delete notification',
  'notifications.deleteConfirm': 'Delete this notification? This cannot be undone.',
  'notifications.deleteFailed': 'Failed to delete notification',
  'notifications.openAlert': 'View alert',
  'notifications.openIntel': 'Open intelligence',
  'notifications.alertTypeLabel': 'Alert type',
  'notifications.alertQuoteLabel': 'Quote',
  'notifications.alertSummaryLabel': 'Summary',
  'notifications.openSource': 'View original',
  'notifications.openMonitor': 'Open monitor',
  'notifications.operationFailed': 'Operation failed',
  'notifications.read': 'Read',
  'notifications.title': 'Notifications',
  'notifications.unnamedMonitor': 'Untitled monitor',
  'notifications.unread': '{{count}} unread',
  'notifications.auditReason': 'Audit',
  'notifications.sourceLabel': 'Source',
  'notifications.triggerItem': 'Triggering item',
  'notifications.monitorLabel': 'Monitor',
  'notifications.alert.badge': 'New alert',
  'notifications.alert.view': 'View',
  'notifications.alert.dismiss': 'Dismiss',
  'notifications.alert.regionLabel': 'Live notifications',
  'profile.displayNamePlaceholder': 'Display name',
  'profile.desktopSection': 'Desktop',
  'profile.desktopEyebrow': 'WORKSTATION',
  'profile.desktopHint': 'Desktop shell preferences for this machine',
  'profile.desktopAutostart': 'Launch at login',
  'profile.desktopAutostartHint':
    'Start ClueArk in the background at login (tray only, no window). You can open the app from the tray icon.',
  'profile.desktopAutostartFailed': 'Could not update launch at login setting',
  'profile.email': 'Email',
  'profile.phone': 'Phone',
  'profile.bindPhone': 'Link phone',
  'profile.bindEmail': 'Link email',
  'profile.bindPhoneHint': 'Mainland China number only. Used to sign in with SMS.',
  'profile.bindEmailHint': 'Link an email so you can also sign in with password or a code.',
  'profile.phoneBound': 'Phone linked',
  'profile.emailBound': 'Email linked',
  'profile.identityEyebrow': 'OPERATOR',
  'profile.accountEyebrow': 'Account',
  'profile.connectGroup': 'Sign-in',
  'profile.accountTitle': 'Profile',

  'profile.accountHint': 'Display name, locale, and calendar timezone',
  'profile.langEn': 'English',
  'profile.langJa': '日本語',
  'profile.langKo': '한국어',
  'profile.langZhCN': '简体中文',
  'profile.language': 'Language',
  'profile.newPassword': 'New password',
  'profile.oldPassword': 'Current password',
  'profile.oldPasswordPlaceholder': 'Current password',
  'profile.passwordHint': 'At least 6 characters',
  'profile.passwordUpdated': 'Password updated',
  'profile.passwordUpdateFailed': 'Could not update password',
  'profile.passwordSet': 'Password set',
  'profile.setPassword': 'Set password',
  'profile.setPasswordFailed': 'Could not set password',
  'profile.setPasswordHint':
    'This account has no login password yet. After setting one, you can sign in with email and password once email is linked.',
  'profile.settingPassword': 'Setting…',
  'profile.save': 'Save profile',
  'profile.saved': 'Profile saved',
  'profile.saving': 'Saving…',
  'profile.security': 'Security',
  'profile.securityEyebrow': 'ACCESS',
  'profile.securityHint': 'Changing password refreshes your session token',
  'profile.subtitle': 'Account & security',
  'profile.timezone': 'Time zone',
  'profile.title': 'Settings',
  'profile.unsaved': 'Unsaved',
  'profile.updatePassword': 'Update password',
  'profile.updatingPassword': 'Updating…',
  'profile.username': 'Username',
  'workspace.retry': 'Retry',
  'workspace.empty': 'Nothing here yet',
  'workspace.expandNav': 'Expand navigation',
  'workspace.collapseNav': 'Collapse',
  'workspace.cmd.palette': 'Command palette',
  'workspace.cmd.placeholder': 'Type a command or jump…',
  'workspace.cmd.empty': 'No matching commands',
  'workspace.restoreLayout': 'Restore workspace on launch',
  'workspace.restoreLayoutHint': 'Remember the last monitor, pane widths, and inspector state.',
  'workspace.openCommandPalette': 'Open command palette',
  'topic.followSimilar': 'Follow similar topics',
  'public.officialEyebrow': 'Living topics, already updating',
  'public.officialTitle': 'Living topics, already updating',
  'public.officialViewAll': 'More topics',
  'public.officialPrev': 'Previous topics',
  'public.officialNext': 'Next topics',
};
