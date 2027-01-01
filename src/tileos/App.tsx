import * as React from 'react'
import { ShortNames } from './features/shortnames'
import { cn } from '@/tileos/lib/utils'
import { PAGE_MAX, PAGE_PX } from '@/tileos/components/ui/page'
import { CenterPop, showPop } from '@/tileos/lib/pop'
import { SureBox } from '@/tileos/components/ui/sure'
import { justUpdated, freshSame } from '@/tileos/lib/device'
import { BUILT } from '@/tileos/lib/version'
import { useStore, homeOf, meOf, type Page } from '@/tileos/store'
import { ROLES, PEOPLE } from '@/tileos/data/model'
import { REAL, awayFromMe, backToMe, leaveSample } from '@/tileos/lib/save'
import { roleDef, seesLeads } from '@/tileos/data/model'
import { Sidebar, TopBar, BottomNav, CommandPalette, DesktopTopBar, AppBadge, UpdatePill } from '@/tileos/components/shell/shell'
import { ReadingBar } from '@/tileos/features/readcard'
import { TipProvider, DockedCtx, OverDockCtx } from '@/tileos/components/ui/overlay'
import { Safe } from '@/tileos/components/ui/safe'
import { Button } from '@/tileos/components/ui/core'
import { MyTasksPage, TaskModal, NewTaskModal, NobodyModal, TheirsHere } from '@/tileos/features/mytasks'
import { CaptureModal } from './features/capture'
import { InboxPage } from '@/tileos/features/inbox'
import { EventModal } from '@/tileos/features/agenda'
import { ActivityModal } from '@/tileos/features/activity'
import { EstimatesPage, EstimateModal, AiPlansModal, EstSendModal, EstChangesModal, EstFollowModal, EstLostModal } from '@/tileos/features/estimates'
import { LostModal } from '@/tileos/features/projects'
import { DirectoryPage, SupplierFormModal, DesignerFormModal, InstallerFormModal } from '@/tileos/features/directory'
import { ItemsPage, ItemModal, ImportItemsModal, NewItemModal } from '@/tileos/features/items'
import { CatalogModal } from '@/tileos/features/catalogpick'
import { EmailModal } from '@/tileos/features/email'
import { SettingModal } from '@/tileos/features/setting'
import { ShortageModal, ReportShortModal } from '@/tileos/features/shortage'
import { ChatModal } from '@/tileos/features/chatview'

import { NewClientModal } from '@/tileos/features/clientform'
import { BillingPage } from '@/tileos/features/billing'
import { ProjectsPage, NewRepairModal, NewProjectModal } from '@/tileos/features/projectlist'
import { MemberModal } from '@/tileos/features/memberform'
import { ContactModal } from '@/tileos/features/contactform'
import { NewPickerModal } from '@/tileos/features/newpicker'
import { ImportClientsModal, ImportModal } from '@/tileos/features/importclients'
import { FreshModal } from './features/testdata'
import { DeleteModal } from '@/tileos/features/cleanup-ui'
import { NewEstimateModal } from '@/tileos/features/estnew'
import { EstWriteModal, EstMailModal } from '@/tileos/features/estwrite'
import { NewAutomationModal, AutomationModal } from '@/tileos/features/automations'
import { PunchNewModal } from '@/tileos/features/punch'
import { POsPage, MaterialPOModal, SupplierOrderModal, NewPOModal } from '@/tileos/features/pos'
import { IPOModal, BookInstallerModal } from '@/tileos/features/pobook'
import { HisPageModal } from '@/tileos/features/sendpo'
import { SendDayModal } from '@/tileos/features/sendday'
import { PickDayModal } from '@/tileos/features/pickday'
import { OwnWaModal } from '@/tileos/features/ownwa'
import { QbRatesModal } from '@/tileos/features/qbratesui'
import { NotifyModal } from '@/tileos/features/notify'
import { PushOpener } from '@/tileos/features/pushopen'
import { NewTilePOModal, PartCameModal } from '@/tileos/features/tilepo'
import { SubPaperModal } from '@/tileos/features/subpapers'
import { SurfaceModal, TileModal } from '@/tileos/features/job/scope-tab'
import { ProjectWindow, RoomModal, ScopeDocModal, FilesModal, HistoryModal, ScopeWinModal } from '@/tileos/features/job/project-window'
import { InstallSurfaceModal } from '@/tileos/features/job/rooms'
import { NeedModal } from '@/tileos/features/requests'
import { BuildRoomsModal } from '@/tileos/features/job/overview'
import { AssignModal, BookingModal } from '@/tileos/features/schedule'
import { MoneyModal } from '@/tileos/features/money'
import { depositOf } from '@/tileos/features/taskbill'
import { FollowUpModal, AwardModal } from '@/tileos/features/pricing'
import { RecordModal } from '@/tileos/features/record'
import { ProblemModal } from '@/tileos/features/problem'
import { TouchupsModal, NoteModal } from '@/tileos/features/touchups'
import { TodosModal } from '@/tileos/features/todos'
import { CrewReportModal } from '@/tileos/features/crewlist'
import { AsksModal } from '@/tileos/features/asks'
import { InstallerModal } from '@/tileos/features/job/checklist'
import { MediaModal, SiteChangeModal, MeetingModal } from '@/tileos/features/field'
import { ChangeOrderModal } from '@/tileos/features/changeorder'
import { ClientPageModal, PortalView } from '@/tileos/features/clientlink'
import { DailyModal } from '@/tileos/features/job/update'
import { FilmHere } from '@/tileos/features/job/filmit'
import { FileModal } from '@/tileos/features/docview'
import { HeightsModal } from '@/tileos/features/heights'
import { DrainModal, ThinsetModal, QtyModal, ReceiveModal, VerifyModal, RolesModal } from '@/tileos/features/resolve'
import { MyNameModal } from '@/tileos/features/myname'
import { JobContactModal } from '@/tileos/features/jobcontacts'
import { FlowPage } from '@/tileos/features/flow-map'
import { SettingsPage, AddPersonModal, InviteModal } from '@/tileos/features/settings'
import { EstLogModal } from '@/tileos/features/estchanges'
import { CrewView } from '@/tileos/features/crew'
import { PayPage, PayWeekModal } from '@/tileos/features/pay-page'
import { BillNewModal, BillPageModal, CrewBillModal, HisPagesModal } from '@/tileos/features/crewbill-ui'
import { ProgressModal } from '@/tileos/features/progress-page'
import { IncomingWatcher } from '@/tileos/features/incoming'
import { DidItModal } from '@/tileos/features/didit'
import { LateModal } from '@/tileos/features/late'
import { CheckInModal } from '@/tileos/features/teamreport'
import { EditProjectModal } from '@/tileos/features/job/plan'
import { DuplicateModal } from '@/tileos/features/job/duplicate'
import { TakeOutModal } from '@/tileos/features/job/takeout'
import { StepModal } from '@/tileos/features/stepwin'
import { BilledBeforeModal } from '@/tileos/features/job/money-tab'
import { GamePlanPage, ReadyToBookModal } from '@/tileos/features/gameplan'
import { LayoutModal, LayoutsModal } from '@/tileos/features/layout'
import { ScopeTalkModal } from '@/tileos/features/scopetalk'
import { BringInModal } from '@/tileos/features/bringin'
import { PapersModal } from '@/tileos/features/papers'
import { CatchUpModal } from '@/tileos/features/catchup'
import { SetupPage } from '@/tileos/features/setup'
import { ClientProfile, DesignerProfile, InstallerProfile, SupplierProfile } from '@/tileos/features/profiles'
import { markScreen } from './lib/opentime'
import { watchKeyboard } from '@/tileos/lib/viewport'
import { noAutofill } from '@/tileos/lib/noautofill'
import { pickNumbers } from '@/tileos/lib/picknumber'
import { OfflineBar, PullToRefresh, QuietTyping } from '@/tileos/components/shell/device-ui'
import { CommissionModal, ClientSalesModal, SalesPeopleModal, CommissionRateModal } from '@/tileos/features/commissions'
import { JobProfitModal, BuilderReportModal } from '@/tileos/features/profit'
import { ReportsPage, reportsFor } from '@/tileos/features/reports'
import { LeadsPage } from '@/tileos/features/leads'
import { LeadGoalModal, LeadPickModal } from '@/tileos/features/leadlist'
import { LeadModal, LeadNewModal, LeadImportModal } from '@/tileos/features/leadwin'
import { WinRateModal } from '@/tileos/features/winrate'
import { QbEstWindow } from '@/tileos/features/qbestlist'
import { EstNoneModal } from '@/tileos/features/estreq'
import { QbWonModal } from '@/tileos/features/qbwon'
import { PoJobModal } from '@/tileos/features/pojob'
import { CrewDayModal } from '@/tileos/features/crewday'
import { AddressesModal } from '@/tileos/features/addresses'
import { TileInModal } from './features/tilein'
import { RoomFinishModal } from './features/roomfinish'
import { FloorsModal } from './features/roomedit'
import { QbScopeModal } from './features/qbscopeui'
import { SendListModal } from './features/sendlist'
import { HandTouchupsModal } from './features/handtouch'
import { ReviewModal } from './features/review'
import { RoundsModal } from './features/rounds'
import { KeptOnPhone } from './features/job/draftkeep'
import { SendBillModal } from './features/sendbill'
import { MailWordsModal } from './features/mailwords'
import { SendingBar } from './features/sending'
import { DailiesModal, TripsModal, StepBatchModal } from './features/batches'
import { PartModal } from './features/job/standing'
import { QbJobsModal } from '@/tileos/features/qbjobsui'
import { VideoModal } from '@/tileos/features/recorder'
import { drawnBy } from '@/tileos/features/here'
import { TileWaitPage } from '@/tileos/features/tilewait'
import { VisitModal, IssueModal, VisitSendModal, VisitSendAllModal } from '@/tileos/features/visit'

function ModalSwitch({ m, level }: { m: any; level: number }) {
  switch (m.t) {
    case 'job': {
      /* a job still being priced opens as its estimate */
      const st = useStore.getState()
      const j = st.jobs[m.id]
      const est = j && ['request', 'estimating', 'proposal', 'followup'].includes(j.stage) ? st.estimates.find((e) => e.jobId === m.id) : undefined
      return est ? <EstimateModal id={est.id} level={level} /> : <ProjectWindow id={m.id} tab={m.tab} level={level} />
    }
    case 'files': return <FilesModal jobId={m.jobId} level={level} />
    case 'history': return <HistoryModal jobId={m.jobId} level={level} />
    case 'room': return <RoomModal jobId={m.jobId} room={m.room} view={m.view} surface={m.surface} level={level} />
    case 'install-surface': return <InstallSurfaceModal jobId={m.jobId} room={m.room} surface={m.surface} level={level} />
    case 'need': return <NeedModal jobId={m.jobId} level={level} />
    case 'sow': return <ScopeDocModal jobId={m.jobId} estId={m.estId} print={m.print} level={level} />
    case 'estimate': return <EstimateModal key={m.desk ? 'desk' : 'est'} id={m.id} desk={m.desk} level={level} />
    case 'estwrite': return <EstWriteModal key={m.est || m.qb} est={m.est} qb={m.qb} ids={m.ids} cut={m.cut} level={level} />
    case 'estmail': return <EstMailModal id={m.id} level={level} />
    case 'estlog': return <EstLogModal id={m.id} level={level} />
    case 'qbnone': return <EstNoneModal id={m.id} name={m.name} of={m.of} level={level} />
    case 'aiplans': return <AiPlansModal estId={m.estId} level={level} />
    case 'task': {
      /* a task that is a getting-ready step opens the step's own window */
      const t = useStore.getState().tasks.find((x) => x.id === m.id)
      const [jobId, k] = (t?.step || '').split(':')
      const dep = k === 'deposit' ? depositOf(useStore.getState(), jobId) : undefined
      if (dep) return <MoneyModal id={dep.id} level={level} />
      if (t && jobId && jobId !== '*' && k && useStore.getState().jobs[jobId]) return <StepModal jobId={jobId} k={k} level={level} />
      /* (Dec 22) a lead's follow-up opens the lead: call them, what they said (that sets the next one) */
      if (t?.lead && t.state !== 'done' && (useStore.getState().leads || []).some((x) => x.id === t.lead)) return <LeadModal id={t.lead} level={level} />
      return <TaskModal id={m.id} level={level} call={!!m.call} ordered={!!m.ordered} follow={!!m.follow} cal={m.cal} reply={m.reply} inbox={m.inbox} />
    }
    case 'step': {
      /* (Dec 28) the deposit is a bill: its own window, the same from everywhere */
      const dep = m.k === 'deposit' ? depositOf(useStore.getState(), m.jobId) : undefined
      return dep ? <MoneyModal id={dep.id} level={level} /> : <StepModal jobId={m.jobId} k={m.k} level={level} />
    }
    case 'new': return <NewPickerModal jobId={m.jobId} level={level} />
    case 'fresh': return <FreshModal mode={m.mode} level={level} />
    case 'delete': return <DeleteModal kind={m.kind} id={m.id} level={level} />
    case 'newauto': return <NewAutomationModal who={m.who} id={m.id} level={level} />
    case 'auto': return <AutomationModal k={m.k} level={level} />
    case 'capture': return <CaptureModal jobId={m.jobId} listen={m.listen} ask={m.ask} level={level} />
    case 'newtask': return <NewTaskModal jobId={m.jobId} fromMsg={m.fromMsg} level={level} />
    case 'problem': return <ProblemModal jobId={m.jobId} level={level} />
    case 'touchups': return <TouchupsModal jobId={m.jobId} level={level} />
    case 'todos': return <TodosModal jobId={m.jobId} who={m.who} ids={m.ids} level={level} />
    case 'asks': return <AsksModal who={m.who} ids={m.ids || []} level={level} />
    case 'note': return <NoteModal jobId={m.jobId} level={level} />
    case 'invite': return <InviteModal k={m.key} level={level} />
    case 'installerwin': return <InstallerModal jobId={m.jobId} level={level} />
    case 'scopewin': return <ScopeWinModal jobId={m.jobId} level={level} />
    case 'crewreport': return <CrewReportModal taskId={m.taskId} day={m.day} level={level} />
    case 'qbjobs': return <QbJobsModal level={level} />
    case 'video': return <VideoModal jobId={m.jobId} from={m.from} update={m.update} chat={m.chat} level={level} />
    case 'visit': return <VisitModal jobId={m.jobId} level={level} />
    case 'issue': return <IssueModal jobId={m.jobId} room={m.room} level={level} />
    case 'visitsend': return <VisitSendModal jobId={m.jobId} level={level} />
    case 'sendbill': return <SendBillModal id={m.id} way={m.way} level={level} />
    case 'visitsendall': return <VisitSendAllModal level={level} />
    case 'rounds': return <RoundsModal level={level} />
    case 'dailies': return <DailiesModal who={m.who} jobs={m.jobs} level={level} />
    case 'trips': return <TripsModal who={m.who} day={m.day} level={level} />
    case 'stepbatch': return <StepBatchModal k={m.k} jobs={m.jobs || []} level={level} />
    case 'part': return <PartModal jobId={m.jobId} track={m.track} step={m.step} level={level} />
    case 'activity': return <ActivityModal entry={m.entry} jobId={m.jobId} level={level} />
    case 'money': {
      /* a change asked on site has its own window: price it, send it, approve it */
      const mm = useStore.getState().money.find((x) => x.id === m.id)
      return mm?.meta ? <ChangeOrderModal id={m.id} level={level} /> : <MoneyModal id={m.id} level={level} />
    }
    case 'po': return <MaterialPOModal id={m.id} level={level} />
    case 'supplierorder': return <SupplierOrderModal level={level} />
    case 'ipo': return <IPOModal id={m.id} cut={m.cut} level={level} />
    case 'hispage': return <HisPageModal m={m as any} level={level} />
    case 'sendday': return <SendDayModal day={m.day} level={level} />
    case 'pickday': return <PickDayModal level={level} />
    case 'ownwa': return <OwnWaModal list={m.list} level={level} />
    case 'book': return <BookInstallerModal jobId={m.jobId} crew={m.crew} instead={m.instead} ests={m.ests} cut={m.cut} level={level} />
    case 'qbrates': return <QbRatesModal level={level} crew={m.crew} />
    case 'newpo': return <NewPOModal jobId={m.jobId} prefill={m.prefill} fromEstimate={m.fromEstimate} fromTakeoff={m.fromTakeoff} fromTask={m.fromTask} level={level} />
    case 'newtilepo': return <NewTilePOModal jobId={m.jobId} tags={m.tags} level={level} />
    case 'moretile': return <NewTilePOModal jobId={m.jobId} tags={m.tags} qty={m.qty} units={m.units} shortId={m.shortId} more level={level} />
    case 'commission': return <CommissionModal jobId={m.jobId} level={level} />
    case 'jobprofit': return <JobProfitModal jobId={m.jobId} level={level} />
    case 'builderreport': return <BuilderReportModal builder={m.builder} level={level} />
    case 'winrate': return <WinRateModal level={level} />
    case 'pojob': return <PoJobModal level={level} />
    case 'qbwon': return <QbWonModal id={m.id} now={m.now} then={m.then} level={level} />
    case 'qbest': return <QbEstWindow id={m.id} ids={m.ids} all={m.all} level={level} />
    case 'addresses': return <AddressesModal level={level} />
    case 'crewday': return <CrewDayModal day={m.day} level={level} />
    case 'clientsales': return <ClientSalesModal clientId={m.clientId} level={level} />
    case 'salespeople': return <SalesPeopleModal level={level} />
    case 'commrate': return <CommissionRateModal level={level} />
    case 'popart': return <PartCameModal id={m.id} level={level} />
    case 'newrepair': return <NewRepairModal level={level} />
    case 'newproject': return <NewProjectModal level={level} name={m.name} address={m.address} />
    case 'bringin': return <BringInModal level={level} />
    case 'papers': return <PapersModal level={level} />
    case 'catchup': return <CatchUpModal level={level} id={m.id} all={m.all} />
    case 'punchnew': return <PunchNewModal jobId={m.jobId} into={m.into} level={level} />
    case 'designer': return <DesignerProfile id={m.id} level={level} />
    case 'sub': return <InstallerProfile id={m.id} level={level} />
    case 'supplier': return <SupplierProfile id={m.id} level={level} />
    case 'supplierform': return <SupplierFormModal name={m.name} level={level} />
    case 'subpaper': return <SubPaperModal crew={m.crew} kind={m.kind} level={level} />
    case 'designerform': return <DesignerFormModal id={m.id} level={level} />
    case 'installerform': return <InstallerFormModal id={m.id} level={level} />
    case 'contact': return <ContactModal clientId={m.clientId} index={m.index} level={level} />
    case 'member': return <MemberModal k={m.key} level={level} />
    case 'item': return <ItemModal id={m.id} level={level} />
    case 'newitem': return <NewItemModal level={level} />
    case 'catalog': return <CatalogModal level={level} />
    case 'importitems': return <ImportItemsModal level={level} />
    case 'email': return <EmailModal what={m.what} level={level} />
    case 'mailwords': return <MailWordsModal k={m.k} level={level} />
    case 'setting': return <SettingModal jobId={m.jobId} level={level} />
    case 'short': return <ShortageModal id={m.id} level={level} />
    case 'chat': return <ChatModal jobId={m.jobId} level={level} />
    case 'readytobook': return <ReadyToBookModal level={level} />
    case 'newclient': return <NewClientModal level={level} id={m.id} />
    case 'importclients': return <ImportClientsModal level={level} />
    case 'import': return <ImportModal kind={m.kind} level={level} />
    case 'payweek': return <PayWeekModal level={level} />
    case 'progress': return <ProgressModal jobId={m.jobId} week={m.week} level={level} />
    case 'didit': return <DidItModal k={m.k} level={level} />
    case 'estsend': return <EstSendModal id={m.id} sent={m.sent} level={level} />
    case 'estchanges': return <EstChangesModal id={m.id} level={level} />
    case 'estfollow': return <EstFollowModal id={m.id} level={level} />
    case 'estlost': return <EstLostModal id={m.id} level={level} />
    case 'billedbefore': return <BilledBeforeModal jobId={m.jobId} level={level} />
    case 'reportshort': return <ReportShortModal jobId={m.jobId} room={m.room} surface={m.surface} level={level} />
    case 'record': return <RecordModal jobId={m.jobId} type={m.type} where={m.where} title={m.title} meetKind={m.meetKind} forTask={m.forTask} level={level} />
    case 'event': return <EventModal id={m.id} level={level} notes={!!m.notes} />
    case 'crewbill': return <CrewBillModal id={m.id} level={level} />
    case 'billpage': return <BillPageModal crew={m.crew} side={m.side} level={level} />
    case 'hispages': return <HisPagesModal crew={m.crew} level={level} />
    case 'crewbillnew': return <BillNewModal crew={m.crew} before={m.before} level={level} />
    case 'layout': return <LayoutModal jobId={m.jobId} room={m.room} surface={m.surface} tile={m.tile} level={level} />
    case 'layouts': return <LayoutsModal jobId={m.jobId} level={level} />
    case 'scopetalk': return <ScopeTalkModal jobId={m.jobId} room={m.room} level={level} />
    case 'surface': return <SurfaceModal jobId={m.jobId} room={m.room} surface={m.surface} edit={!!m.edit} level={level} />
    case 'roomfinish': return <RoomFinishModal jobId={m.jobId} room={m.room} level={level} />
    case 'floors': return <FloorsModal jobId={m.jobId} level={level} />
    case 'qbscope': return <QbScopeModal jobId={m.jobId} level={level} />
    case 'tile': return <TileModal jobId={m.jobId} tag={m.tag} room={m.room} surface={m.surface} level={level} />
    case 'daily': return <DailyModal key={`${m.jobId}:${m.day || ''}:${m.review ? 1 : 0}${m.before ? ':b' : ''}`} jobId={m.jobId} room={m.room} day={m.day} review={m.review} before={m.before} film={(day) => <FilmHere jobId={m.jobId} day={day} />} level={level} />
    case 'media': return <MediaModal items={m.items} index={m.index} level={level} />
    case 'file': return <FileModal id={m.id} back={m.back} rename={m.rename} level={level} />
    case 'sitechange': return <SiteChangeModal jobId={m.jobId} room={m.room} surface={m.surface} level={level} />
    case 'coapprove': return <ChangeOrderModal id={m.id} level={level} />
    case 'clientpage': return <ClientPageModal client={m.client} job={m.job} level={level} />
    case 'meeting': return <MeetingModal taskId={m.taskId} jobId={m.jobId} kind={m.kind} level={level} />
    case 'heights': return <HeightsModal jobId={m.jobId} taskId={m.taskId} level={level} />
    case 'followup': return <FollowUpModal jobId={m.jobId} outcome={m.outcome} level={level} />
    case 'award': return <AwardModal jobId={m.jobId} level={level} />
    case 'newreq': return <NewEstimateModal level={level} name={m.name} address={m.address} est={m.est} lead={m.lead} />
    case 'lost': return <LostModal level={level} />
    case 'customer': return <ClientProfile id={m.id} level={level} />
    case 'assign': return <AssignModal jobId={m.jobId} crew={m.crew} start={m.start} level={level} />
    case 'booking': return <BookingModal id={m.id} level={level} />
    case 'drain': return <DrainModal level={level} />
    case 'thinset': return <ThinsetModal level={level} />
    case 'qty': return <QtyModal jobId={m.jobId} tag={m.tag} level={level} />
    case 'receive': return <ReceiveModal matId={m.matId} level={level} />
    case 'receivetile': return <TileInModal jobId={m.jobId} tag={m.tag} part={m.part} level={level} />
    case 'verify': return <VerifyModal taskId={m.taskId} level={level} />
    case 'roles': return <RolesModal level={level} />
    case 'myname': return <MyNameModal level={level} />
    case 'jobcontact': return <JobContactModal jobId={m.jobId} index={m.index} level={level} />
    case 'late': return <LateModal who={m.who} role={m.role} job={m.job} level={level} />
    case 'notify': return <NotifyModal level={level} at={m.at} />
    case 'checkin': return <CheckInModal who={m.who} level={level} />
    case 'sendlist': return <SendListModal who={m.who} by={m.by} from={m.from} level={level} />
    case 'handtouch': return <HandTouchupsModal who={m.who} back={m.back} level={level} />
    case 'review': return <ReviewModal who={m.who} level={level} />
    case 'nobodylist': return <NobodyModal level={level} />
    case 'editproject': return <EditProjectModal id={m.id} level={level} />
    case 'dupproject': return <DuplicateModal id={m.id} level={level} />
    case 'takeout': return <TakeOutModal fileId={m.fileId} level={level} />
    case 'addperson': return <AddPersonModal level={level} />
    /* (Dec 22) Leads: one lead, a new one, bringing them in, the week's goal */
    case 'lead': return <LeadModal id={m.id} level={level} />
    /* (Dec 23) a project at a glance: where it is, what's wrong, what's next — Open for all of it */
    case 'leadnew': return <LeadNewModal level={level} id={m.id} />
    case 'leadimport': return <LeadImportModal level={level} clients={m.clients} />
    case 'leadgoal': return <LeadGoalModal level={level} />
    case 'leadpick': return <LeadPickModal level={level} address={m.address} pin={m.pin} />
    case 'buildrooms': return <BuildRoomsModal jobId={m.jobId} level={level} />
    default: return null
  }
}

/* (Dec 29, 18:54) a phone's list opens the same window right in its line's place */
drawnBy((w) => <ModalSwitch m={w} level={-1} />)

function ModalHost() {
  const modals = useStore((s) => s.modals)
  return (
    <>
      {/* a window that can't be drawn doesn't open; the page under it stays as it was */}
      {modals.map((m, i) => (
        <Safe key={[i, m.t, m.id || m.jobId || m.taskId || m.matId || '', m.tab || '', m.room || '', m.view || '', m.surface || '', m.tag || ''].join(':')} name={`Window ${m.t}`}
          /* (Dec 28) it can't be drawn: it's closed, and it says so, never a tap that does nothing */
          onFail={() => { useStore.getState().closeLevel(i); showPop({ title: 'That didn’t open', sub: 'Close Tile OS, open it again and try once more.' }) }}>
          {/* (Dec 7) one opened from a list with its window beside it is drawn there (overlay's Modal) */}
          <DockedCtx.Provider value={!!m.dock}><OverDockCtx.Provider value={i > 0 && modals.slice(0, i).every((x) => x.dock)}><TheirsHere theirs={m.theirs}><ModalSwitch m={m} level={i} /></TheirsHere></OverDockCtx.Provider></DockedCtx.Provider>
        </Safe>
      ))}
    </>
  )
}

/** a page that can't be drawn: one calm line and a way back, never a blank screen (the menu stays) */
function PageTrouble() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center" data-page-trouble>
      <div className="text-[1.0625rem] font-semibold text-ink">This page didn’t load</div>
      <div className="text-[0.875rem] text-muted">Reload to try again.</div>
      <Button variant="primary" className="mt-1" onClick={() => window.location.reload()}>Reload</Button>
    </div>
  )
}

/* the one page still on the old layout (padded, centered); the rest use the full-width page template */
const LEGACY: string[] = ['flow']

function useNarrow(q = '(max-width: 1023px)') {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches
  const [m, setM] = React.useState(get)
  React.useEffect(() => {
    const mq = window.matchMedia?.(q)
    if (!mq) return
    const f = () => setM(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [q])
  return m
}

export default function App() {
  const narrow = useNarrow()
  /* the phone's keyboard: the bar on top and the windows stay where they belong while typing */
  React.useEffect(() => { watchKeyboard(); noAutofill(); pickNumbers() }, [])
  /* the first screen is on: how long opening took is kept (the account menu shows it) */
  React.useEffect(() => { requestAnimationFrame(() => requestAnimationFrame(markScreen)) }, [])
  /* Get the latest version came back on the same one: it was already the newest. (Dec 28) A newer one that came by itself
     says nothing */
  React.useEffect(() => { justUpdated(); if (freshSame()) setTimeout(() => showPop({ title: 'You have the newest version', sub: `Version ${BUILT}` }), 400) }, [])
  /* (Dec 8) touch-ups an installer ticked on his list's page (the link sent on WhatsApp): the office's app picks them up */
  React.useEffect(() => { void import('@/tileos/features/flows').then((m) => m.watchLinkTicks()).catch(() => { /* the next open */ }); void import('@/tileos/features/posend').then((m) => m.watchPoAnswers()).catch(() => { /* the next open */ }); void import('@/tileos/features/jobchat').then((m) => m.watchChat()).catch(() => { /* the next open */ }) }, [])
  /* (Dec 8) a project whose installer was picked while its crew still said the one before: put right, once */
  React.useEffect(() => { const t = setTimeout(() => { void import('@/tileos/features/flows2').then((m) => { m.fixInstallers(); m.watchSpots() }).catch(() => { /* the next open */ }) }, 3000); return () => clearTimeout(t) }, [])
  /* (Dec 10) a project over the installer budget: Accounting hears, once for each share */
  React.useEffect(() => { void import('@/tileos/features/budget').then((m) => m.watchBudget()).catch(() => { /* the next open */ }) }, [])
  /* (Dec 22) WhatsApp in: each message that came to the company's number, gone through once by the admin's app */
  React.useEffect(() => { void import('@/tileos/features/wain').then((m) => m.watchWhatsApp()).catch(() => { /* the next open */ }) }, [])
  /* (Dec 10) a project at its touch-ups has one list: a to-do that's work on it goes on the touch-ups. And a picture
     dropped where it isn't taken never opens over the app */
  React.useEffect(() => { void import('@/tileos/features/touchfold').then((m) => m.watchTouchFold()).catch(() => { /* the next open */ }); void import('@/tileos/lib/dropfiles').then((m) => m.guardDrops()).catch(() => { /* fine */ }) }, [])
  const role = useStore((s) => s.role)
  const route = useStore((s) => s.route)
  const away = useStore((s) => awayFromMe(s))
  /* (Dec 28) any report ticked for this login */
  const reports = useStore((s) => reportsFor(s).length > 0)
  /* (Dec 22) a custom login: its own pages (Settings → Team) */
  const ownPages = useStore((s) => (REAL.me ? s.team.find((x) => x.key === REAL.me)?.pages : undefined))
  const navList = ownPages?.length ? ownPages : roleDef(role).nav
  const allowed: string[] = role === 'crew' ? ['crew'] : [...navList.filter((k) => k !== 'profit'), ...(reports ? ['commissions', 'reports', 'profit', 'team'] : []), ...(seesLeads(navList) ? ['leads'] : []), 'tasks', 'inbox', 'flow', 'job', ...(role === 'owner' ? ['settings'] : []), ...(role === 'owner' || role === 'pm' ? ['setup'] : []), ...(['clients', 'designers', 'subs', 'suppliers'].some((k) => navList.includes(k)) ? ['directory'] : []), ...(navList.includes('upcoming') ? ['schedule'] : [])]
  const page: Page = allowed.includes(route.page) ? route.page : homeOf(role).page

  let body: React.ReactNode = null
  switch (page) {
    case 'today':
    case 'tasks': body = <MyTasksPage key={role} />; break
    case 'inbox': body = <InboxPage />; break
    case 'upcoming': body = <GamePlanPage />; break
    case 'estimates': body = <EstimatesPage />; break
    case 'setup': body = <SetupPage />; break
    case 'pos': body = <POsPage />; break
    case 'tile': body = <TileWaitPage />; break
    case 'pay': body = <PayPage />; break
    /* (Dec 24) Reports: Profit, the team report, Commissions and the win rate, as its tabs (old links come here too) */
    case 'commissions':
    case 'reports':
    case 'profit': body = <ReportsPage />; break
    case 'leads': body = <LeadsPage />; break
    case 'projects': body = <ProjectsPage />; break
    case 'directory':
    case 'clients':
    case 'designers':
    case 'subs':
    case 'suppliers': body = <DirectoryPage first={page} />; break
    case 'schedule': body = <GamePlanPage />; break
    case 'money': body = <BillingPage />; break
    case 'items': body = <ItemsPage />; break
    case 'flow': body = <FlowPage />; break
    case 'settings': body = <SettingsPage />; break
    case 'team': body = <ReportsPage />; break
  }

  return (
    <TipProvider delayDuration={250}>
      {role === 'crew' ? (
        <><OfflineBar /><CrewView /></>
      ) : role === 'client' ? (
        <PortalView />
      ) : (
        <div className="min-h-screen bg-canvas">
          <Sidebar />
          {/* (Dec 23, v20) a computer: the page on the warm stone beside the light menu, its lists and boxes in paper white */}
          <div className="lg:pl-[var(--menu-w)]">
            {REAL.sampleView && <SampleBar />}
            {away && <PreviewBar />}
            <OfflineBar />
            <TopBar />
            <DesktopTopBar />
            {/* (a computer: room under the last line, so the helper's round button never sits on a line's button) */}
            {/* (Dec 8) Today and the Inbox on a computer: the page exactly the screen's height — nothing under it to scroll,
                so the page never moves (only the list and what's open beside it scroll, each in its own place) */}
            <main key={page + (route.id || '')} className={cn(!LEGACY.includes(page) && 'pb-[calc(5rem+env(safe-area-inset-bottom,0))] lg:pb-24', 'lg:[&:has(>[data-page-frame])]:pb-0 lg:[&:has(>*>[data-page-frame])]:pb-0', 'lg:min-h-screen')} data-page-sheet-main>
              <Safe name={`Page ${page}`} fallback={<PageTrouble />}>
                {LEGACY.includes(page) ? <div data-page-frame className={cn('mx-auto w-full pb-28 pt-6 max-lg:pb-32 max-sm:pt-5', PAGE_MAX, PAGE_PX)}>{body}</div> : body}
              </Safe>
            </main>
          </div>
          <BottomNav />
          <UpdatePill />
          <ReadingBar />
          <IncomingWatcher />
          <AppBadge />
          <ShortNames />
          <KeptOnPhone />
          <PushOpener />
        </div>
      )}
      <ModalHost />
      <CommandPalette />
      <CenterPop />
      <SureBox />
      <SendingBar />
      <PullToRefresh />
      <QuietTyping />
    </TipProvider>
  )
}

/** the real app, full of sample projects for a look around: say so, and one tap back to the company's own data */
function SampleBar() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#2c4a3e] px-4 py-2 text-[0.8125rem] text-white/90">
      <span><b className="font-semibold text-white">Sample projects</b> · made-up jobs to try everything on. Nothing here is saved, and your own projects aren’t touched.</span>
      <button onClick={leaveSample} data-leave-sample className="rounded-md bg-white/15 px-2.5 py-1 text-[0.78125rem] font-semibold text-white hover:bg-white/25">Back to my projects</button>
    </div>
  )
}
/** while the admin looks through another login's eyes: whose, one line, and one tap back */
function PreviewBar() {
  const role = useStore((s) => s.role)
  const open = useStore((s) => s.open)
  const label = ROLES.find((r) => r.key === role)?.label.split(' · ')[0] || role
  const who = PEOPLE[meOf(role)]
  const name = who && !/^(Estimator|Back office|Accounting|Site manager|Office)$/i.test(who.name) ? who.short : ''
  return (
    <div className="on-green flex min-h-11 items-center gap-1 bg-forest-800 pl-6 pr-3 text-[0.875rem] max-md:pl-4 max-md:pr-2 max-md:pt-[env(safe-area-inset-top,0px)]" data-preview-bar>
      <span className="min-w-0 flex-1 truncate text-ink-2">{name ? <><b className="font-semibold text-ink">{name}’s screen</b><span className="max-sm:hidden"> · {label}</span></> : <b className="font-semibold text-ink">{label}</b>}</span>
      <button type="button" onClick={() => open({ t: 'roles' })} className="shrink-0 rounded-full px-3 py-1.5 font-medium text-ink-2 transition-colors hover:bg-wash hover:text-ink">Someone else</button>
      <button type="button" onClick={backToMe} className="shrink-0 rounded-full bg-wash px-3 py-1.5 font-semibold text-ink transition-colors hover:bg-wash-2" data-preview-back>Back to me</button>
    </div>
  )
}
