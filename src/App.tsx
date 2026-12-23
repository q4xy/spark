import { useEffect, useState } from 'react';
import { Hash } from 'lucide-react';
import { AdminDirectoryTab } from './components/AdminDirectoryTab';
import { ChannelChatView, ChannelsTabList } from './components/ChannelsView';
import { ChatWindow } from './components/ChatWindow';
import { LoginScreen } from './components/LoginScreen';
import { NewChatModal } from './components/NewChatModal';
import { ProfileSetupScreen } from './components/ProfileSetupScreen';
import { SettingsTab } from './components/SettingsTab';
import { Sidebar } from './components/Sidebar';
import { SparkLogo } from './components/SparkLogo';
import { ToastStack } from './components/Toast';
import { useAuth } from './hooks/useAuth';
import { useMessenger } from './hooks/useMessenger';
import { DEFAULT_CHANNELS, type SparkThemeId } from './lib/constants';
import type { ActiveTab, ChannelInfo } from './lib/types';
import { cn } from './lib/utils';

export function App() {
  const auth = useAuth();
  const messenger = useMessenger({
    enabled: auth.status === 'authorized',
    myUid: auth.uid,
    myEmail: auth.email,
    myDisplayName: auth.displayName,
    myUsername: auth.username,
    myBio: auth.bio,
    myAvatarColor: auth.avatarColor,
    myAvatarUrl: auth.avatarUrl,
    isSandbox: auth.isSandbox,
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('chats');
  const [activeChannel, setActiveChannel] = useState<ChannelInfo | null>({
    ...DEFAULT_CHANNELS[0],
  });
  const [showMobileChannel, setShowMobileChannel] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);

  // Per-chat theme defaults cleanly to Portfolio Green Dark Obsidian
  const activeChatTheme: SparkThemeId =
    (messenger.activeConversationId && messenger.chatThemes[messenger.activeConversationId]) ||
    'obsidian';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeChatTheme);
  }, [activeChatTheme]);

  if (auth.status === 'loading') {
    return (
      <div className="flex h-[100dvh] w-full flex-col items-center justify-center bg-[var(--bg-app)]">
        <SparkLogo size="lg" className="mb-3" />
        <p className="text-xs text-[var(--text-muted)]">Loading Spark…</p>
      </div>
    );
  }

  if (
    auth.status === 'unauthenticated' ||
    auth.status === 'verify-email' ||
    auth.status === 'password-setup'
  ) {
    return (
      <LoginScreen
        status={auth.status}
        pendingEmail={auth.email}
        error={auth.error}
        info={auth.info}
        onGoogleSignIn={auth.signInGoogle}
        onEmailSignIn={auth.signInEmail}
        onEmailSignUp={auth.signUpEmail}
        onResetPassword={auth.resetPassword}
        onCheckVerified={auth.checkEmailVerified}
        onResendVerification={auth.resendVerification}
        onSignOut={auth.signOut}
        onEnterSandbox={auth.enterSandboxPreview}
        onClearMessages={auth.clearMessages}
        onEmailMagicLink={auth.sendEmailMagicLink}
        onSetPassword={auth.setPassword}
      />
    );
  }

  if (auth.status === 'username-setup') {
    return (
      <ProfileSetupScreen
        displayName={auth.displayName}
        avatarUrl={auth.avatarUrl}
        email={auth.email}
        onComplete={auth.completeUsernameSetup}
        onSignOut={auth.signOut}
      />
    );
  }

  const handleStartChat = async (peerEmail: string, peerName?: string) => {
    await messenger.startConversation(peerEmail, peerName);
    setActiveTab('chats');
  };

  const showMobileMain =
    (activeTab === 'chats' && Boolean(messenger.activeConversationId)) ||
    (activeTab === 'channels' && showMobileChannel && Boolean(activeChannel));

  const tabBody =
    activeTab === 'channels' ? (
      <ChannelsTabList
        activeChannelId={activeChannel?.id || null}
        onSelectChannel={(ch) => {
          setActiveChannel(ch);
          setShowMobileChannel(true);
        }}
        myEmail={auth.email}
        onToast={messenger.pushToast}
      />
    ) : activeTab === 'admin' && auth.isAdmin ? (
      <AdminDirectoryTab
        myEmail={auth.email}
        isSandbox={auth.isSandbox}
        onBack={() => setActiveTab('settings')}
        onStartChat={handleStartChat}
        onToast={messenger.pushToast}
      />
    ) : activeTab === 'settings' ? (
      <SettingsTab
        email={auth.email}
        displayName={auth.displayName}
        username={auth.username}
        bio={auth.bio}
        avatarUrl={auth.avatarUrl}
        avatarColor={auth.avatarColor}
        isAdmin={auth.isAdmin}
        isSandbox={auth.isSandbox}
        onUpdateProfile={auth.updateProfile}
        onExportBackup={messenger.exportBackup}
        onImportBackup={messenger.importBackup}
        onWipeLocalData={messenger.wipeLocalData}
        getLocalStorageStats={messenger.getLocalStorageStats}
        onSignOut={auth.signOut}
        onOpenAdmin={() => setActiveTab('admin')}
        onToast={messenger.pushToast}
      />
    ) : null;

  return (
    <div
      data-theme={activeChatTheme}
      className="themed-surface flex h-[100dvh] w-full overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
    >
      {/* Adaptive Sidebar Panel:
          - Mobile (<768px): w-full when no chat open
          - Tablet (768px-1024px): clamp(240px, 32vw, 300px)
          - Laptop/Desktop (>1024px): clamp(280px, 24vw, 340px) */}
      <div
        className={cn(
          'h-full shrink-0 overflow-hidden',
          showMobileMain
            ? 'hidden md:flex md:w-[clamp(240px,32vw,300px)] lg:w-[clamp(280px,24vw,340px)]'
            : 'flex w-full md:w-[clamp(240px,32vw,300px)] lg:w-[clamp(280px,24vw,340px)]'
        )}
      >
        <Sidebar
          myEmail={auth.email}
          myDisplayName={auth.displayName}
          myUsername={auth.username}
          myAvatarColor={auth.avatarColor}
          myAvatarUrl={auth.avatarUrl}
          isSandbox={auth.isSandbox}
          isOnline={messenger.isOnline}
          pendingOutboxCount={messenger.pendingOutboxCount}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          conversations={messenger.conversations}
          activeConversationId={messenger.activeConversationId}
          presenceMap={messenger.presenceMap}
          isBootstrapping={messenger.isBootstrapping}
          totalUnreadCount={messenger.totalUnreadCount}
          onSelectConversation={(id) => void messenger.openConversation(id)}
          onStartChatByUser={handleStartChat}
          onOpenNewChat={() => setShowNewChat(true)}
        >
          {tabBody}
        </Sidebar>
      </div>

      {/* Main Content Panel */}
      <main
        className={cn(
          'h-full min-w-0 flex-1 overflow-hidden',
          showMobileMain ? 'flex' : 'hidden md:flex'
        )}
      >
        {activeTab === 'channels' && activeChannel ? (
          <ChannelChatView
            channel={activeChannel}
            myUid={auth.uid}
            myEmail={auth.email}
            myDisplayName={auth.displayName}
            myUsername={auth.username}
            myAvatarColor={auth.avatarColor}
            myAvatarUrl={auth.avatarUrl}
            isSandbox={auth.isSandbox}
            onBack={() => setShowMobileChannel(false)}
            onToast={messenger.pushToast}
          />
        ) : activeTab === 'channels' ? (
          <div className="hidden h-full flex-1 flex-col items-center justify-center bg-[var(--bg-app)] text-center md:flex">
            <Hash className="mb-2 h-10 w-10 text-[var(--text-muted)]" />
            <p className="text-sm text-[var(--text-muted)]">Pick a channel to start chatting.</p>
          </div>
        ) : (
          <ChatWindow
            conversation={messenger.activeConversation}
            messages={messenger.activeMessages}
            myEmail={auth.email}
            peerPresence={
              messenger.activeConversation
                ? messenger.presenceMap[messenger.activeConversation.peerEmail]
                : undefined
            }
            isOnline={messenger.isOnline}
            chatTheme={activeChatTheme}
            onChangeChatTheme={(theme) => {
              if (messenger.activeConversationId) {
                messenger.setChatTheme(messenger.activeConversationId, theme);
              }
            }}
            onBack={() => void messenger.openConversation(null)}
            onSendText={async (text, replyTo) => {
              if (!messenger.activeConversationId) return;
              await messenger.sendMessage({
                conversationId: messenger.activeConversationId,
                type: 'text',
                text,
                replyTo,
              });
            }}
            onSendSnap={async ({ dataUrl, caption, viewOnce }) => {
              if (!messenger.activeConversationId) return;
              await messenger.sendMessage({
                conversationId: messenger.activeConversationId,
                type: 'snap',
                text: caption,
                snapDataUrl: dataUrl,
                viewOnce,
              });
            }}
            onSendAttachment={async (attachment) => {
              if (!messenger.activeConversationId) return;
              await messenger.sendMessage({
                conversationId: messenger.activeConversationId,
                type: attachment.type,
                snapDataUrl: attachment.type === 'video' ? attachment.mediaDataUrl : attachment.mediaDataUrl,
                mediaBlobKey: attachment.mediaBlobKey,
                videoMime: attachment.videoMime,
                fileName: attachment.fileName,
                fileSize: attachment.fileSize,
                fileMime: attachment.fileMime,
                fileDataUrl: attachment.fileDataUrl,
                fileBlobKey: attachment.fileBlobKey,
                storageProvider: attachment.storageProvider,
                storageKey: attachment.storageKey,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
              });
            }}
            onTogglePin={async (message) => {
              if (!messenger.activeConversationId) return;
              await messenger.togglePinMessage(messenger.activeConversationId, message);
            }}
            onOpenSnap={async (messageId) => {
              if (!messenger.activeConversationId) return;
              await messenger.openSnapMessage(messageId, messenger.activeConversationId);
            }}
            onDeleteMessage={async (messageId) => {
              if (!messenger.activeConversationId) return;
              await messenger.deleteMessage(messageId, messenger.activeConversationId);
            }}
            onDeleteConversation={messenger.removeConversation}
            onToast={messenger.pushToast}
          />
        )}
      </main>

      {showNewChat && (
        <NewChatModal
          myEmail={auth.email}
          isSandbox={auth.isSandbox}
          presenceMap={messenger.presenceMap}
          onClose={() => setShowNewChat(false)}
          onStartChat={handleStartChat}
        />
      )}

      <ToastStack toasts={messenger.toasts} onDismiss={messenger.dismissToast} />
    </div>
  );
}

export default App;
