import { Component, type ReactNode } from 'react'
import { FullScreenNotice, NoticeButton } from './FullScreenNotice'
import { exportFile, startOverAfterCrash } from '../lib/persistence'
import { t } from '../i18n'

/**
 * Without this, any error while drawing leaves a blank page and no way to reach the
 * timeline. A class, because React offers error boundaries in no other form.
 */
export class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return (
      <FullScreenNotice title={t('crashTitle')} text={t('crashText')}>
        <NoticeButton primary onClick={() => location.reload()}>
          {t('reload')}
        </NoticeButton>
        <NoticeButton onClick={() => void exportFile()}>{t('exportJson')}</NoticeButton>
        {/* The way out if the saved timeline itself causes the crash. */}
        <NoticeButton onClick={() => void startOverAfterCrash()}>{t('resetDemo')}</NoticeButton>
      </FullScreenNotice>
    )
  }
}
