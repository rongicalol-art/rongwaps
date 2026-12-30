import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../utils/cn';
import {
  ActionButton,
  AvatarStack,
  AppIcon,
  ConfirmationDialog,
  EmptyState,
  IconActionButton,
  SearchField,
  StickyWorkspaceHeader,
  type StickyWorkspaceHeaderMenuToggle,
} from '../../lib/widgets';
import { FolderShareDrawer } from './components/FolderShareDrawer';
import { useFolderCollaboration } from './hooks/useFolderCollaboration';
import { isFolderOwner, canEditFolder, memberAvatarColor } from '../../utils/vocabulary/folderCollaboration';
import { useLibrary } from './hooks/useLibrary';
import { useWordListImport } from './hooks/useWordListImport';
import { ReviewHubCard } from './components/ReviewHubCard';
import { useReviewOverview } from '../../hooks/useReviewOverview';
import { useExtraReviewCount } from '../../hooks/useDailyReview';
import { useTocflReadiness } from '../../hooks/useTocflReadiness';
import { LibraryTocflProgressCard } from './components/LibraryTocflProgressCard';
import { FolderModal } from './FolderModal';
import { DeleteCardModal } from './DeleteCardModal';
import { DeleteFolderModal } from './DeleteFolderModal';
import { LibrarySkeleton } from './components/LibrarySkeleton';
import { LibraryCardGrid } from './components/LibraryCardGrid';
import { LibraryHomeView } from './components/LibraryHomeView';
import { MoveCardsDialog } from './MoveCardsDialog';
import { EditCardDialog } from './EditCardDialog';
import { ContextMenu, type ContextMenuAction, type MenuPoint } from '../../lib/widgets';
import type { DBDictionaryEntry } from '../../types/database';
import type { UserFlashcard } from '../../types/models';
import { useAppStore } from '../../store/useAppStore';

interface LibraryScreenProps {
  onStartReview: () => void;
  onStartMoreReview: () => void;
  onNavigateToPath: () => void;
  onAddCard?: () => void;
  onPlayFlashcards?: () => void;
  /** Mobile hamburger shown overlaid left in the sticky header (Library home). */
  menuToggle?: StickyWorkspaceHeaderMenuToggle;
}

export function LibraryScreen({ onStartReview, onStartMoreReview, onNavigateToPath, onAddCard, onPlayFlashcards, menuToggle }: LibraryScreenProps) {
  useWordListImport();
  const {
    toggleFavorite,
    setDictionaryWord,
    libraryActiveFolder,
    setLibraryActiveFolder,
    deleteFolderTarget,
    setDeleteFolderTarget,
    confirmDeleteFolder,
    searchQuery,
    setSearchQuery,
    allCollections,
    isLoadingFavs,
    showFolderModal,
    setShowFolderModal,
    newFolderName,
    setNewFolderName,
    selectedFolderColorId,
    setSelectedFolderColorId,
    isCreatingFolder,
    handleCreateFolder,
    editFolderId,
    openEditFolder,
    editCardTarget,
    setEditCardTarget,
    saveEditedCard,
    deleteTargetId,
    setDeleteTargetId,
    handleDeleteCustomCard,
    confirmDelete,
    activeCollection,
    items,
    recentItems,
    activeView,
    setActiveView,
    isSelecting,
    selectedKeys,
    toggleSelected,
    getItemKey,
    bulkRemoveOpen,
    setBulkRemoveOpen,
    confirmBulkRemove,
    moveOpen,
    setMoveOpen,
    moveSelectedTo,
    currentUser,
  } = useLibrary();

  const collaboration = useFolderCollaboration(activeView, libraryActiveFolder);
  const folders = useAppStore((state) => state.customFolders);
  const overview = useReviewOverview();
  // Only words whose cards still exist (a deleted card keeps its review record), as on the review's end screen.
  // Paused while an activity is open, like the overview, so answers don't re-render this screen.
  const activityOpen = useAppStore((state) => Boolean(state.activeActivity));
  const extraReviewCount = useExtraReviewCount(overview.dailyCompleted === true && !activityOpen);
  const tocflReadiness = useTocflReadiness();

  const isStarred = libraryActiveFolder === 'starred';
  const totalCount = activeCollection?.count ?? 0;
  /** The open folder's name inside a sentence: quoted, a learner's own name is never put through the interface translator. */
  const folderName = isStarred ? activeCollection.title : activeCollection.title && `“${activeCollection.title}”`;

  // Home and an open folder scroll in the same area: a folder opens at its top, and Back returns to where home was left.
  const rootRef = useRef<HTMLDivElement>(null);
  const homeScroll = useRef(0);
  const shownView = useRef(activeView);
  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest('main');
    if (!scroller || shownView.current === activeView) return;
    shownView.current = activeView;
    scroller.scrollTop = activeView === 'folder' ? 0 : homeScroll.current;
    if (activeView === 'home') homeScroll.current = 0;
  }, [activeView]);

  const handleOpenCard = useCallback(
    (card: DBDictionaryEntry | UserFlashcard) => {
      setDictionaryWord(
        isStarred
          ? (card as DBDictionaryEntry).traditional
          : (card as UserFlashcard).traditional || card.simplified
      );
    },
    [isStarred, setDictionaryWord]
  );

  const handleRemoveCard = useCallback(
    (card: DBDictionaryEntry | UserFlashcard) => {
      if (isStarred) toggleFavorite((card as DBDictionaryEntry).traditional);
      else void handleDeleteCustomCard((card as UserFlashcard).id);
    },
    [isStarred, toggleFavorite, handleDeleteCustomCard]
  );

  const [menu, setMenu] = useState<{ kind: 'folder' | 'card'; id: string; name: string; point: MenuPoint } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const editable = canEditFolder(collaboration.activeFolder);
  const canShareOpenFolder = Boolean(currentUser && collaboration.activeFolder);

  const handleCardMenu = useCallback(
    (card: DBDictionaryEntry | UserFlashcard, point: MenuPoint) => {
      const custom = card as UserFlashcard;
      setMenu({ kind: 'card', id: custom.id, name: custom.traditional || custom.simplified, point });
    },
    [],
  );

  const menuFolder = folders.find((folder) => folder.id === menu?.id);
  const menuOwner = isFolderOwner(menuFolder);
  const menuActions: ContextMenuAction[] = !menu ? [] : menu.kind === 'folder' ? [
    ...(currentUser && menuFolder ? [{ id: 'share', label: 'Share', icon: 'share' as const, onSelect: () => collaboration.setShareFolderId(menu.id) }] : []),
    ...(menuOwner ? [{ id: 'edit', label: 'Edit folder', icon: 'pencil' as const, onSelect: () => openEditFolder(menu.id) }] : []),
    { id: 'delete', label: menuOwner ? 'Delete folder' : 'Leave folder', icon: 'trash', danger: true, onSelect: () => { if (menuFolder) setDeleteFolderTarget(menuFolder); } },
  ] : [
    { id: 'edit', label: 'Edit card', icon: 'pencil', onSelect: () => {
      const card = (items as UserFlashcard[]).find((item) => item.id === menu.id);
      if (card) setEditCardTarget(card);
    } },
    { id: 'delete', label: 'Delete card', icon: 'trash', danger: true, onSelect: () => void handleDeleteCustomCard(menu.id) },
  ];

  return (
    <div ref={rootRef} className="relative flex flex-1 w-full flex-col text-ui-ink">
      <StickyWorkspaceHeader
        title={activeView === 'folder' ? (activeCollection.title ?? 'Folder') : 'Library'}
        titleAsWritten={activeView === 'folder' && activeCollection.id !== 'starred' && Boolean(activeCollection.title)}
        menuToggle={activeView === 'home' ? menuToggle : undefined}
        leftSlot={activeView === 'folder' ? activeCollection.icon : undefined}
        rightContent={
          activeView === 'folder' ? (
            <div className="flex items-center gap-2">
              {totalCount > 0 && (
                <span
                  className="whitespace-nowrap text-[11px] font-black uppercase tracking-widest text-ui-muted max-sm:hidden"
                  aria-label={`${totalCount} ${totalCount === 1 ? 'card' : 'cards'}`}
                >
                  {totalCount} {totalCount === 1 ? 'card' : 'cards'}
                </span>
              )}
              {(collaboration.activeFolder?.memberCount ?? 0) > 1 && collaboration.members && (
                <span aria-label="Folder people">
                  <AvatarStack people={collaboration.members.map((member) => ({ name: member.display_name || 'Learner', color: memberAvatarColor(member.avatar_color) }))} />
                </span>
              )}
              {canShareOpenFolder && (
                <IconActionButton variant="surface" label="Share" icon={<AppIcon name="share" size={20} />} onClick={() => collaboration.setShareFolderId(libraryActiveFolder)} />
              )}
            </div>
          ) : undefined
        }
        onBack={
          activeView === 'folder'
            ? () => {
                setSearchQuery('');
                setActiveView('home');
              }
            : undefined
        }
        backLabel="Back to Library"
      />

      <div className="mx-auto w-full max-w-6xl px-4 pb-5 md:px-8">
        <SearchField
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={activeView === 'folder' ? folderName ? `Search ${folderName}` : 'Search folder' : 'Search folders'}
          label={activeView === 'folder' ? folderName ? `Search ${folderName}` : 'Search folder' : 'Search the library'}
        />
      </div>

      {activeView === 'home' && (
        <motion.div
          key="home-view"
          className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-4 pb-32 pt-0 md:px-8 sm:pb-24"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
        >
          <LibraryHomeView
            reviewCard={<ReviewHubCard overview={overview} extraCount={extraReviewCount} onStartReview={onStartReview} onStartMoreReview={onStartMoreReview} onNavigateToPath={onNavigateToPath} />}
            progressCard={<LibraryTocflProgressCard readiness={tocflReadiness} />}
            collections={allCollections}
            recentItems={recentItems}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSelectCollection={(id) => {
              // Read before the folder's shorter page moves it.
              homeScroll.current = rootRef.current?.closest('main')?.scrollTop ?? 0;
              setLibraryActiveFolder(id);
              setSearchQuery('');
              setActiveView('folder');
            }}
            onFolderMenu={(id, point) => {
              const folder = allCollections.find((collection) => collection.id === id);
              if (folder) setMenu({ kind: 'folder', id, name: folder.title, point });
            }}
            onCreateFolder={() => {
              setNewFolderName('');
              setShowFolderModal(true);
            }}
            onSelectWord={setDictionaryWord}
          />
        </motion.div>
      )}

      {activeView === 'folder' && (
        <motion.div
          key="folder-view"
          className="mx-auto flex w-full min-h-full max-w-6xl flex-col px-4 pb-36 pt-0 md:px-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
        >
          <AnimatePresence mode="wait">
            {isLoadingFavs && isStarred ? (
              <motion.div
                key="library-skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="w-full"
              >
                <LibrarySkeleton />
              </motion.div>
            ) : items.length === 0 && searchQuery.trim() ? (
              <EmptyState
                key="empty-search"
                icon="search"
                iconBg="bg-ui-surface"
                iconColor="text-ui-muted"
                title="No matching cards"
                description={folderName ? `Nothing in ${folderName} matches your search.` : 'Nothing in this folder matches your search.'}
                action={
                  <ActionButton variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                    Clear search
                  </ActionButton>
                }
              />
            ) : items.length === 0 && (isStarred || !onAddCard || !editable) ? (
              <EmptyState
                key="empty-folder"
                icon={isStarred ? 'bookmarkFilled' : 'folder'}
                iconBg={activeCollection?.lightBg || 'bg-feedback-warning/15'}
                iconColor={isStarred ? 'text-feedback-warning-text' : activeCollection?.accentColor}
                title={isStarred ? 'No saved words' : 'No cards yet'}
                description={isStarred ? 'Save words from Dictionary.' : undefined}
              />
            ) : (
              <LibraryCardGrid
                items={items}
                isStarred={isStarred}
                libraryActiveFolder={libraryActiveFolder}
                onAddCard={editable ? onAddCard : undefined}
                tone={activeCollection}
                onRemoveCard={handleRemoveCard}
                onOpenCard={handleOpenCard}
                onCardMenu={editable ? handleCardMenu : undefined}
                isSelecting={editable && isSelecting}
                selectedKeys={selectedKeys}
                getItemKey={getItemKey}
                onToggleSelect={(card) => toggleSelected(getItemKey(card))}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}

      <FolderModal
        showFolderModal={showFolderModal}
        setShowFolderModal={setShowFolderModal}
        newFolderName={newFolderName}
        setNewFolderName={setNewFolderName}
        selectedColorId={selectedFolderColorId}
        setSelectedColorId={setSelectedFolderColorId}
        isCreatingFolder={isCreatingFolder}
        handleCreateFolder={handleCreateFolder}
        mode={editFolderId ? 'edit' : 'create'}
      />
      <EditCardDialog card={editCardTarget} onSave={saveEditedCard} onClose={() => setEditCardTarget(null)} />
      {menu && <ContextMenu point={menu.point} label={menu.kind === 'folder' ? `“${menu.name}” folder options` : `“${menu.name}” card options`} actions={menuActions} onClose={closeMenu} />}
      <DeleteCardModal
        deleteTargetId={deleteTargetId}
        setDeleteTargetId={setDeleteTargetId}
        confirmDelete={confirmDelete}
      />
      <FolderShareDrawer
        currentUserId={currentUser?.id}
        folder={collaboration.shareFolder}
        members={collaboration.members}
        error={collaboration.error}
        busy={collaboration.busy}
        onClose={() => collaboration.setShareFolderId(null)}
        onRetry={collaboration.retry}
        onRemove={(userId) => void collaboration.removeMember(userId)}
        onCopyLink={collaboration.invite}
        onSetRole={(userId, role) => void collaboration.setRole(userId, role)}
        onLeave={() => { if (collaboration.shareFolder) { setDeleteFolderTarget(collaboration.shareFolder); collaboration.setShareFolderId(null); } }}
      />
      <DeleteFolderModal
        deleteFolderTarget={deleteFolderTarget}
        setDeleteFolderTarget={setDeleteFolderTarget}
        confirmDeleteFolder={confirmDeleteFolder}
      />

      {bulkRemoveOpen && (
        <ConfirmationDialog
          title={`Remove ${selectedKeys.size} ${selectedKeys.size === 1 ? 'card' : 'cards'}?`}
          description={isStarred ? 'They will leave your saved words.' : 'This action cannot be undone.'}
          confirmLabel="Remove"
          confirmLoadingLabel="Removing..."
          cancelLabel="Cancel"
          onConfirm={confirmBulkRemove}
          onCancel={() => setBulkRemoveOpen(false)}
        />
      )}
      <MoveCardsDialog
        open={moveOpen}
        selectedCount={selectedKeys.size}
        folders={allCollections.filter((collection) => collection.id !== 'starred' && collection.id !== libraryActiveFolder && canEditFolder(folders.find((folder) => folder.id === collection.id)))}
        onMove={(folderId) => void moveSelectedTo(folderId)}
        onClose={() => setMoveOpen(false)}
      />

      {activeView === 'folder' && editable && isSelecting && (
        <div className="workspace-window pointer-events-none fixed bottom-0 right-0 z-50 bg-gradient-to-t from-ui-canvas via-ui-canvas/95 to-transparent pb-sheet-safe pt-10">
          <div className="mx-auto w-full max-w-md px-4 md:px-6">
            {selectedKeys.size === 0 ? (
              <p className="pointer-events-auto pb-3 text-center text-[15px] font-extrabold text-ui-muted">Tap cards to select them</p>
            ) : (
              <div className="pointer-events-auto flex gap-3">
                {!isStarred && (
                  <ActionButton variant="secondary" size="lg" fullWidth onClick={() => setMoveOpen(true)} edgeColor="var(--color-ui-divider)" className="!border-ui-divider">
                    <span>Move {selectedKeys.size}</span>
                  </ActionButton>
                )}
                <ActionButton variant="danger" size="lg" fullWidth onClick={() => setBulkRemoveOpen(true)}>
                  <span>Remove {selectedKeys.size}</span>
                </ActionButton>
              </div>
            )}
          </div>
        </div>
      )}

      {activeView === 'folder' && !isSelecting && onPlayFlashcards && activeCollection.count > 0 && (
        <div className="workspace-window pointer-events-none fixed bottom-0 right-0 z-50 bg-gradient-to-t from-ui-canvas via-ui-canvas/95 to-transparent pb-sheet-safe pt-10">
          <div className="mx-auto w-full max-w-md px-4 md:px-6">
            <ActionButton
              size="lg"
              fullWidth
              onClick={() => {
                setSearchQuery('');
                onPlayFlashcards();
              }}
              edgeColor={activeCollection.colorBack}
              aria-label="Start flashcards"
              className="pointer-events-auto min-h-14 btn-touch-primary"
              frontClassName={cn(activeCollection.accentBg, activeCollection.onAccent)}
            >
              <AppIcon name="play" size={20} />
              <span>Study {activeCollection.count} {activeCollection.count === 1 ? 'card' : 'cards'}</span>
            </ActionButton>
          </div>
        </div>
      )}
    </div>
  );
}
