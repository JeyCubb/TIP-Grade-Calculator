    // ----- DOM REFERENCES & STATE -----
    let CS_WEIGHT = 0.5;
    let EXAM_WEIGHT = 0.5;
    let PREV_WEIGHT = 0.0;
    let categoryCount = 0;

    const categoriesEl = document.getElementById('categories');
    const examScoreEl = document.getElementById('exam-score');
    const examTotalEl = document.getElementById('exam-total');
    const prevGradeRowEl = document.getElementById('prev-grade-row');
    const prevGradeEl = document.getElementById('prev-grade');
    const prevErrorEl = document.getElementById('prev-error');
    const pillCsEl = document.getElementById('pill-cs');
    const mixCsEl = document.getElementById('mix-cs');
    const mixCsCommaEl = document.getElementById('mix-cs-comma');
    const mixExamEl = document.getElementById('mix-exam');
    const mixExamCommaEl = document.getElementById('mix-exam-comma');
    const mixPrevEl = document.getElementById('mix-prev');
    const summaryEl = document.getElementById('summary');
    const targetEqEl = document.getElementById('target-eq');
    const targetSelectWrapperEl = document.getElementById('target-select-wrapper');
    const targetSelectDisplayEl = document.getElementById('target-select-display');
    const targetSelectLabelEl = document.getElementById('target-select-label');
    const targetSelectOptionsEl = document.getElementById('target-select-options');

    function updateTargetSelectUI(val) {
      if (targetSelectLabelEl) {
        targetSelectLabelEl.textContent = val;
      }
      if (targetSelectOptionsEl) {
        const optionItems = targetSelectOptionsEl.querySelectorAll('.target-option-item');
        optionItems.forEach(item => {
          if (item.getAttribute('data-value') === val) {
            item.classList.add('selected');
          } else {
            item.classList.remove('selected');
          }
        });
      }
    }

    const resCsEl = document.getElementById('res-cs');
    const resExamEl = document.getElementById('res-exam');
    const resFinalEl = document.getElementById('res-final');
    const resEqEl = document.getElementById('res-eq');

    // ----- USER PROFILES, SUBJECTS & PERSISTENCE -----
    const STORAGE_KEY_PROFILES = 'tip_gc_profiles_v2';
    const STORAGE_KEY_ACTIVE_USER = 'tip_gc_active_profile_v2';
    const STORAGE_KEY_PASSWORDS = 'tip_gc_profile_passwords';
    const STORAGE_KEY_UNLOCKED = 'tip_gc_unlocked_profiles_session';
    const STORAGE_KEY_FAVORITES = 'tip_gc_fav_profiles';
    const STORAGE_KEY_LAST_ACCESSED = 'tip_gc_last_accessed';

    function getFavoriteProfiles() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_FAVORITES);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    function toggleProfileFavorite(user) {
      if (!user || user === 'No Profile') return false;
      try {
        let favs = getFavoriteProfiles();
        if (favs.includes(user)) {
          favs = favs.filter(u => u !== user);
        } else {
          favs.push(user);
        }
        localStorage.setItem(STORAGE_KEY_FAVORITES, JSON.stringify(favs));
        return favs.includes(user);
      } catch (e) {
        console.warn("Failed to toggle profile favorite:", e);
        return false;
      }
    }

    function getProfileLastAccessed(user) {
      if (!user || user === 'No Profile') return null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
        const map = raw ? JSON.parse(raw) : {};
        if (map[user]) return map[user];
        const safe = user.replace(/[\.#\$\[\]]/g, '_');
        if (map[safe]) return map[safe];
        return null;
      } catch (e) {
        return null;
      }
    }

    function recordProfileAccess(user) {
      if (!user || user === 'No Profile') return;
      try {
        const raw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
        const map = raw ? JSON.parse(raw) : {};
        const now = Date.now();
        map[user] = now;
        localStorage.setItem(STORAGE_KEY_LAST_ACCESSED, JSON.stringify(map));

        // Sync to Firebase in real time across all devices
        if (firebaseDb) {
          const safeUser = user.replace(/[\.#\$\[\]]/g, '_');
          firebaseDb.ref(`tip_grade_calculator/last_accessed__global/${safeUser}`).set({
            user: user,
            timestamp: now
          }).catch(err => {
            console.warn("Failed to sync last accessed timestamp to cloud:", err);
          });
        }
      } catch (e) {
        console.warn("Failed to record profile access:", e);
      }
    }

    function formatLastAccessed(ts) {
      if (!ts) {
        return `<div class="accessed-dt"><span class="accessed-empty">Not Accessed</span></div>`;
      }
      const d = new Date(ts);
      if (isNaN(d.getTime())) {
        return `<div class="accessed-dt"><span class="accessed-empty">Not Accessed</span></div>`;
      }
      const dateStr = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      const timeStr = d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
      return `<div class="accessed-dt"><span class="accessed-date">${dateStr}</span><span class="accessed-time">${timeStr}</span></div>`;
    }
    
    let activeUser = 'No Profile';
    let userProfiles = ['No Profile'];
    let profilePasswords = {};
    let unlockedProfiles = [];

    function initUnlockedProfiles() {
      try {
        const stored = sessionStorage.getItem(STORAGE_KEY_UNLOCKED);
        if (stored) {
          unlockedProfiles = JSON.parse(stored) || [];
        }
      } catch (e) {
        unlockedProfiles = [];
      }
    }
    initUnlockedProfiles();

    function markProfileUnlocked(username) {
      if (!username || username === 'No Profile') return;
      if (!unlockedProfiles.includes(username)) {
        unlockedProfiles.push(username);
        try {
          sessionStorage.setItem(STORAGE_KEY_UNLOCKED, JSON.stringify(unlockedProfiles));
        } catch (e) {}
      }
    }

    function revokeProfileAuth(username) {
      // Remove from unlocked list so switching back requires password again
      if (!username || username === 'No Profile') return;
      unlockedProfiles = unlockedProfiles.filter(u => u !== username);
      try {
        sessionStorage.setItem(STORAGE_KEY_UNLOCKED, JSON.stringify(unlockedProfiles));
      } catch (e) {}
    }

    function isProfileAuthenticated(username) {
      if (!username || username === 'No Profile') return true;
      const pass = getProfilePassword(username);
      if (!pass) return true; // No password required
      return unlockedProfiles.includes(username);
    }

    function getProfilePassword(username) {
      if (!username || username === 'No Profile') return '';
      return profilePasswords[username] || '';
    }

    function setProfilePassword(username, password) {
      if (!username || username === 'No Profile') return;
      const cleanPass = password ? String(password).trim() : '';
      const safeUser = username.replace(/[\.#\$\[\]]/g, '_');
      if (cleanPass) {
        profilePasswords[username] = cleanPass;
        markProfileUnlocked(username); // Creator is automatically authenticated
      } else {
        delete profilePasswords[username];
      }
      localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
      if (firebaseDb) {
        try {
          if (cleanPass) {
            firebaseDb.ref(`tip_grade_calculator/passwords__global/${safeUser}`).set(cleanPass);
          } else {
            firebaseDb.ref(`tip_grade_calculator/passwords__global/${safeUser}`).remove();
          }
          firebaseDb.ref('tip_grade_calculator/_lastSender').set(clientId);
        } catch (e) {
          console.warn("Password cloud sync error:", e);
        }
      }
      updateProfileLockUI();
    }

    function updateProfileLockUI() {
      const lockBtn = document.getElementById('btn-profile-lock');
      const lockIcon = document.getElementById('lock-icon');
      const deleteUserBtn = document.getElementById('btn-delete-user');
      const renameUserBtn = document.getElementById('btn-rename-user');
      if (!lockBtn || !lockIcon) return;

      if (!activeUser || activeUser === 'No Profile') {
        lockBtn.style.display = 'none';
        if (deleteUserBtn) deleteUserBtn.style.display = 'none';
        if (renameUserBtn) renameUserBtn.style.display = 'none';
        return;
      }

      lockBtn.style.display = 'inline-flex';
      const password = getProfilePassword(activeUser);

      if (password) {
        // Locked state
        lockBtn.classList.add('is-locked');
        lockBtn.title = `Profile '${activeUser}' is Password Protected (Click to Unlock/Change)`;
        lockIcon.innerHTML = `
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        `;
        if (deleteUserBtn) deleteUserBtn.style.display = 'none';
        if (renameUserBtn) renameUserBtn.style.display = 'none';
      } else {
        // Unlocked state
        lockBtn.classList.remove('is-locked');
        lockBtn.title = `Profile '${activeUser}' is Unlocked (Click to Set Password)`;
        lockIcon.innerHTML = `
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
          <path d="M7 11V7a5 5 0 0 1 9.9-1"/>
        `;
        if (deleteUserBtn) deleteUserBtn.style.display = 'inline-flex';
        if (renameUserBtn) renameUserBtn.style.display = 'inline-flex';
      }
    }

    function triggerSaveToast() {}

    function initUserProfilesAndSubjects() {
      const storedProfiles = localStorage.getItem(STORAGE_KEY_PROFILES);
      if (storedProfiles) {
        try {
          const parsed = JSON.parse(storedProfiles);
          if (Array.isArray(parsed) && parsed.length > 0) {
            userProfiles = parsed;
          }
        } catch (e) {}
      }

      const storedPasswords = localStorage.getItem(STORAGE_KEY_PASSWORDS);
      if (storedPasswords) {
        try {
          profilePasswords = JSON.parse(storedPasswords) || {};
        } catch (e) {
          profilePasswords = {};
        }
      }

      if (!userProfiles.includes('No Profile')) {
        userProfiles.unshift('No Profile');
      }

      // Migrate existing 'Jacob' data to 'JeyCub' if present
      if (localStorage.getItem('tip_gc_data_Jacob') && !localStorage.getItem('tip_gc_data_JeyCub')) {
        localStorage.setItem('tip_gc_data_JeyCub', localStorage.getItem('tip_gc_data_Jacob'));
      }
      if (localStorage.getItem('tip_gc_sheet_Jacob') && !localStorage.getItem('tip_gc_sheet_JeyCub')) {
        localStorage.setItem('tip_gc_sheet_JeyCub', localStorage.getItem('tip_gc_sheet_Jacob'));
      }
      if (profilePasswords['Jacob'] && !profilePasswords['JeyCub']) {
        profilePasswords['JeyCub'] = profilePasswords['Jacob'];
        delete profilePasswords['Jacob'];
        localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
      }

      // Filter out stale or ghost profiles
      userProfiles = userProfiles.filter(u => u !== 'qs');
      localStorage.removeItem('tip_gc_data_qs');
      localStorage.removeItem('tip_gc_sheet_qs');

      // Replace legacy 'Jacob' with 'JeyCub' in userProfiles list
      userProfiles = userProfiles.map(u => u === 'Jacob' ? 'JeyCub' : u);

      // Clean up orphaned JeyCub if renamed to JeyCubsusuwiwofoowlwodgor
      if (userProfiles.includes('JeyCubsusuwiwofoowlwodgor') && userProfiles.includes('JeyCub')) {
        userProfiles = userProfiles.filter(u => u !== 'JeyCub');
        localStorage.removeItem('tip_gc_data_JeyCub');
        localStorage.removeItem('tip_gc_sheet_JeyCub');
      }

      // Only seed 'JeyCub' if there are zero registered user profiles
      const existingUserProfiles = userProfiles.filter(u => u && u !== 'No Profile');
      if (existingUserProfiles.length === 0) {
        userProfiles.push('JeyCub');
      }
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));

      // Check URL query parameters for profile (?profile=JeyCub)
      const urlParams = new URLSearchParams(window.location.search);
      let urlProfile = urlParams.get('profile');
      if (urlProfile === 'Jacob') urlProfile = 'JeyCub';

      let savedActiveUser = localStorage.getItem(STORAGE_KEY_ACTIVE_USER);
      if (savedActiveUser === 'Jacob') savedActiveUser = 'JeyCub';

      let desiredProfile = 'No Profile';
      if (urlProfile && userProfiles.includes(urlProfile)) {
        desiredProfile = urlProfile;
      } else if (urlProfile && urlProfile.trim()) {
        const cleanName = urlProfile.trim();
        if (!userProfiles.includes(cleanName)) {
          userProfiles.push(cleanName);
          localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
        }
        desiredProfile = cleanName;
      } else if (savedActiveUser && userProfiles.includes(savedActiveUser)) {
        desiredProfile = savedActiveUser;
      } else {
        desiredProfile = 'No Profile';
      }

      // Check if the loaded profile requires password auth on initial visit
      if (desiredProfile !== 'No Profile' && !isProfileAuthenticated(desiredProfile)) {
        activeUser = 'No Profile';
        setTimeout(() => {
          promptProfilePassword(desiredProfile, () => {
            // On success
            activeUser = desiredProfile;
            localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
            updateProfileUrl();
            renderUserProfileDropdown();
            updateProfileLockUI();
            loadUserData(activeUser);
            loadSheetData();
          }, () => {
            // On cancel, remain on No Profile
            activeUser = 'No Profile';
            localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
            updateProfileUrl();
            renderUserProfileDropdown();
            updateProfileLockUI();
            loadUserData(activeUser);
            loadSheetData();
            openProfilePromptModal();
          });
        }, 150);
      } else {
        activeUser = desiredProfile;
      }
      if (activeUser && activeUser !== 'No Profile') {
        recordProfileAccess(activeUser);
      }

      localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
      updateProfileUrl();
      renderUserProfileDropdown();
      updateProfileLockUI();

      const isPhoneDevice = window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
      if (isPhoneDevice || activeUser === 'No Profile') {
        openProfilePromptModal();
      }
    }

    function updateProfileUrl() {
      const currentUrl = new URL(window.location.href);
      if (activeUser && activeUser !== 'No Profile') {
        currentUrl.searchParams.set('profile', activeUser);
      } else {
        currentUrl.searchParams.delete('profile');
      }
      window.history.replaceState({}, '', currentUrl.toString());
    }

    function autoFitProfileLabel() {
      const label = document.getElementById('active-profile-label');
      const btn = document.getElementById('btn-profile-selector');
      if (!label || !btn) return;

      label.style.removeProperty('--profile-label-font-size');
      label.style.fontSize = '';

      let currentFontSize = parseFloat(window.getComputedStyle(label).fontSize);
      if (!currentFontSize || isNaN(currentFontSize)) currentFontSize = 16;
      const minFontSize = 9.5;

      let size = currentFontSize;
      while (label.scrollWidth > label.clientWidth && size > minFontSize) {
        size -= 0.5;
        label.style.setProperty('--profile-label-font-size', `${size}px`);
      }
    }

    function renderUserProfileDropdown() {
      const select = document.getElementById('user-selector');
      if (select) {
        select.innerHTML = '';
        userProfiles.forEach(u => {
          const opt = document.createElement('option');
          opt.value = u;
          opt.textContent = u;
          if (u === activeUser) opt.selected = true;
          select.appendChild(opt);
        });
      }
      const label = document.getElementById('active-profile-label');
      if (label) {
        label.textContent = activeUser || 'No Profile';
        label.title = activeUser ? `Active Profile: ${activeUser}` : 'No Profile';
        autoFitProfileLabel();
      }
      const btnProfileSelector = document.getElementById('btn-profile-selector');
      if (btnProfileSelector) {
        btnProfileSelector.title = activeUser ? `Active Profile: ${activeUser} (Click to Switch)` : 'Click to Select / Switch Profile';
      }
    }

    function promptProfilePassword(targetUser, onSuccess, onCancel) {
      if (!profileLockModal) return;

      if (lockModalError) {
        lockModalError.style.display = 'none';
        lockModalError.textContent = '';
      }

      if (lockModalTitle) lockModalTitle.textContent = `Profile Locked (${targetUser})`;
      if (lockModalSubtitle) lockModalSubtitle.textContent = `Enter the password to access this profile.`;
      if (lockPasswordInput) {
        lockPasswordInput.value = '';
        lockPasswordInput.placeholder = "Enter password";
      }
      if (lockModalPrimaryBtn) {
        lockModalPrimaryBtn.textContent = "Unlock & Enter";
        lockModalPrimaryBtn.style.background = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
      }
      if (lockModalSecondaryBtn) {
        lockModalSecondaryBtn.style.display = 'inline-flex';
        lockModalSecondaryBtn.textContent = "Cancel";
      }

      const normalizePass = (p) => {
        if (!p) return '';
        return String(p)
          .trim()
          .replace(/[\u2018\u2019]/g, "'") // convert smart single quotes to straight quote
          .replace(/[\u201C\u201D]/g, '"'); // convert smart double quotes to straight quote
      };

      // Temporary override handlers for prompt mode
      const submitHandler = () => {
        const entered = normalizePass(lockPasswordInput ? lockPasswordInput.value : '');
        const actual = normalizePass(getProfilePassword(targetUser));

        const isMatch = (candidate) => {
          if (!entered || !candidate) return false;
          return entered === candidate || entered.toLowerCase() === candidate.toLowerCase();
        };

        if (isMatch(actual)) {
          markProfileUnlocked(targetUser);
          cleanup();
          closeLockModal();
          if (typeof onSuccess === 'function') onSuccess();
          return;
        }

        // If local check failed, check Firebase in real-time in case desktop updated recently
        if (firebaseDb) {
          if (lockModalPrimaryBtn) {
            lockModalPrimaryBtn.disabled = true;
            lockModalPrimaryBtn.textContent = "Checking...";
          }
          const safeTarget = targetUser.replace(/[\.#\$\[\]]/g, '_');
          firebaseDb.ref(`tip_grade_calculator/passwords__global/${safeTarget}`).once('value')
            .then(snapshot => {
              const cloudPass = normalizePass(snapshot.val());
              if (cloudPass) {
                profilePasswords[targetUser] = cloudPass;
                localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
              }
              if (isMatch(cloudPass)) {
                markProfileUnlocked(targetUser);
                cleanup();
                closeLockModal();
                if (typeof onSuccess === 'function') onSuccess();
                return;
              }
              showPasswordError();
            })
            .catch(() => {
              showPasswordError();
            })
            .finally(() => {
              if (lockModalPrimaryBtn) {
                lockModalPrimaryBtn.disabled = false;
                lockModalPrimaryBtn.textContent = "Unlock & Enter";
              }
            });
        } else {
          showPasswordError();
        }

        function showPasswordError() {
          if (lockModalError) {
            lockModalError.textContent = "Incorrect password. Please try again.";
            lockModalError.style.display = 'block';
          }
          if (lockPasswordInput) {
            lockPasswordInput.select();
          }
        }
      };

      const cancelHandler = () => {
        cleanup();
        closeLockModal();
        if (typeof onCancel === 'function') onCancel();
      };

      const keyHandler = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitHandler();
        } else if (e.key === 'Escape') {
          cancelHandler();
        }
      };

      function cleanup() {
        if (lockModalPrimaryBtn) lockModalPrimaryBtn.removeEventListener('click', submitHandler);
        if (lockModalSecondaryBtn) lockModalSecondaryBtn.removeEventListener('click', cancelHandler);
        if (btnCloseLockModal) btnCloseLockModal.removeEventListener('click', cancelHandler);
        if (lockPasswordInput) lockPasswordInput.removeEventListener('keydown', keyHandler);
        // Restore standard handlers
        attachStandardLockModalHandlers();
      }

      // Detach standard handlers while in prompt mode
      detachStandardLockModalHandlers();

      if (lockModalPrimaryBtn) lockModalPrimaryBtn.addEventListener('click', submitHandler);
      if (lockModalSecondaryBtn) lockModalSecondaryBtn.addEventListener('click', cancelHandler);
      if (btnCloseLockModal) btnCloseLockModal.addEventListener('click', cancelHandler);
      if (lockPasswordInput) lockPasswordInput.addEventListener('keydown', keyHandler);

      profileLockModal.style.display = 'flex';
      setTimeout(() => {
        profileLockModal.classList.add('open');
        if (lockPasswordInput) {
          lockPasswordInput.focus();
        }
      }, 10);
    }

    function switchProfileWithAuth(targetUser) {
      if (!targetUser) return;
      if (isTemporaryMode) {
        disableTemporaryMode(false);
      }
      if (targetUser === activeUser) {
        loadUserData(activeUser);
        loadSheetData();
        return;
      }

      if (targetUser === 'No Profile' || isProfileAuthenticated(targetUser)) {
        // Switching to an open profile — revoke the outgoing locked profile's session now
        if (activeUser && activeUser !== 'No Profile' && getProfilePassword(activeUser)) {
          revokeProfileAuth(activeUser);
        }
        saveUserData();
        const isNewProfile = !userProfiles.includes(targetUser) && targetUser !== 'No Profile';
        activeUser = targetUser;
        if (isNewProfile) {
          userProfiles.push(targetUser);
          localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
        }
        localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
        if (activeUser && activeUser !== 'No Profile') {
          recordProfileAccess(activeUser);
        }
        updateProfileUrl();
        renderUserProfileDropdown();
        renderProfileModalList();
        updateProfileLockUI();
        loadUserData(activeUser);
        loadSheetData();
        if (isNewProfile) {
          saveUserData();
          saveSheetData();
        }
        if (activeUser === 'No Profile') {
          openProfilePromptModal();
        }
      } else {
        // Target profile needs a password — revert dropdown immediately so no visual glitch
        renderUserProfileDropdown();

        promptProfilePassword(targetUser, () => {
          // Password confirmed — NOW revoke the outgoing profile's session and switch
          if (activeUser && activeUser !== 'No Profile' && getProfilePassword(activeUser)) {
            revokeProfileAuth(activeUser);
          }
          saveUserData();
          const isNewProfile = !userProfiles.includes(targetUser) && targetUser !== 'No Profile';
          activeUser = targetUser;
          if (isNewProfile) {
            userProfiles.push(targetUser);
            localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
          }
          localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
          updateProfileUrl();
          renderUserProfileDropdown();
          renderProfileModalList();
          updateProfileLockUI();
          loadUserData(activeUser);
          loadSheetData();
          if (isNewProfile) {
            saveUserData();
            saveSheetData();
          }
        }, () => {
          // Cancelled — stay on current profile, dropdown already reverted above
          renderUserProfileDropdown();
          if (activeUser === 'No Profile') {
            openProfilePromptModal();
          }
        });
      }
    }

    function selectProfileFromModal(username) {
      if (!username) return;
      closeProfilePromptModal();
      switchProfileWithAuth(username);
    }

    function showCustomPrompt({
      title = 'Rename Profile',
      subtitle = '',
      defaultValue = '',
      placeholder = 'Enter new username',
      confirmText = 'Rename',
      cancelText = 'Cancel',
      validate = null
    } = {}) {
      return new Promise((resolve) => {
        const modal = document.getElementById('app-confirm-modal');
        if (!modal) {
          resolve(prompt(title, defaultValue));
          return;
        }

        const iconEl = document.getElementById('app-confirm-modal-icon');
        const titleEl = document.getElementById('app-confirm-modal-title');
        const subtitleEl = document.getElementById('app-confirm-modal-subtitle');
        const contentEl = document.getElementById('app-confirm-modal-content');
        const confirmBtn = document.getElementById('app-confirm-modal-confirm');
        const cancelBtn = document.getElementById('app-confirm-modal-cancel');
        const closeBtn = document.getElementById('app-confirm-modal-close');

        if (iconEl) {
          iconEl.style.background = 'rgba(249, 115, 22, 0.15)';
          iconEl.style.color = 'var(--accent-primary)';
          iconEl.innerHTML = `
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          `;
        }

        if (titleEl) titleEl.textContent = title;
        if (subtitleEl) {
          subtitleEl.textContent = subtitle;
          subtitleEl.style.display = subtitle ? 'block' : 'none';
        }

        if (contentEl) {
          contentEl.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:0.4rem; margin-top:0.35rem;">
              <input type="text" id="custom-prompt-input" value="${defaultValue}" placeholder="${placeholder}" maxlength="25"
                style="width:100%; box-sizing:border-box; padding:0.45rem 0.65rem; font-size:0.85rem; font-family:inherit; background:var(--bg-input); border:1.5px solid var(--border-color); border-radius:var(--radius-md); color:var(--text-primary); outline:none; transition:var(--transition);" />
              <div id="custom-prompt-error" style="color:var(--color-error); font-size:0.75rem; font-weight:600; display:none;"></div>
            </div>
          `;
        }

        const input = document.getElementById('custom-prompt-input');
        const errorEl = document.getElementById('custom-prompt-error');

        if (confirmBtn) {
          confirmBtn.textContent = confirmText;
          confirmBtn.className = 'btn btn-sm btn-confirm-primary';
        }
        if (cancelBtn) {
          cancelBtn.textContent = cancelText;
          cancelBtn.style.display = 'inline-flex';
        }

        let isDone = false;
        function finish(result) {
          if (isDone) return;
          isDone = true;
          modal.classList.remove('open');
          setTimeout(() => {
            modal.style.display = 'none';
          }, 220);
          cleanup();
          resolve(result);
        }

        function onConfirm() {
          const val = input ? input.value.trim() : '';
          if (typeof validate === 'function') {
            const err = validate(val);
            if (err) {
              if (errorEl) {
                errorEl.textContent = err;
                errorEl.style.display = 'block';
              }
              if (input) {
                input.style.borderColor = 'var(--color-error)';
                input.focus();
                input.select();
              }
              return;
            }
          }
          finish(val);
        }

        function onCancel() {
          finish(null);
        }

        function onKeyDown(e) {
          if (e.key === 'Escape') {
            e.stopPropagation();
            finish(null);
          }
          if (e.key === 'Enter') {
            e.stopPropagation();
            onConfirm();
          }
        }

        function onOverlayClick(e) {
          if (e.target === modal) finish(null);
        }

        function cleanup() {
          confirmBtn?.removeEventListener('click', onConfirm);
          cancelBtn?.removeEventListener('click', onCancel);
          closeBtn?.removeEventListener('click', onCancel);
          modal?.removeEventListener('click', onOverlayClick);
          document.removeEventListener('keydown', onKeyDown);
        }

        confirmBtn?.addEventListener('click', onConfirm);
        cancelBtn?.addEventListener('click', onCancel);
        closeBtn?.addEventListener('click', onCancel);
        modal?.addEventListener('click', onOverlayClick);
        document.addEventListener('keydown', onKeyDown);

        modal.style.display = 'flex';
        requestAnimationFrame(() => {
          modal.classList.add('open');
          if (input) {
            input.focus();
            input.select();
          }
        });
      });
    }

    async function handleRenameProfile(p) {
      if (!p || p === 'No Profile') {
        showCustomAlert({
          title: 'Cannot Rename',
          subtitle: 'Protected guest state',
          iconBg: 'rgba(245, 158, 11, 0.15)',
          iconColor: 'var(--color-warning)',
          iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
          htmlContent: '<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Cannot rename the default <strong style="color:var(--text-primary);">No Profile</strong> guest state.</p>'
        });
        return;
      }

      if (getProfilePassword(p)) {
        showCustomAlert({
          title: 'Profile Locked',
          subtitle: 'Password protection active',
          iconBg: 'rgba(245, 158, 11, 0.15)',
          iconColor: 'var(--color-warning)',
          iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
          htmlContent: `<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Profile <strong style="color:var(--text-primary);">&quot;${p}&quot;</strong> is locked. Unlock the profile before renaming.</p>`
        });
        return;
      }

      doPromptRename(p);
    }

    async function doPromptRename(oldName) {
      const newName = await showCustomPrompt({
        title: 'Rename Profile',
        subtitle: '',
        defaultValue: oldName,
        placeholder: 'Enter new username',
        confirmText: 'Save New Name',
        cancelText: 'Cancel',
        validate: (val) => {
          if (!val || !val.trim()) return 'Profile name cannot be blank.';
          const clean = val.trim();
          if (clean === 'No Profile') return '"No Profile" is a reserved name.';
          if (clean.toLowerCase() !== oldName.toLowerCase() && userProfiles.some(u => u.toLowerCase() === clean.toLowerCase())) {
            return `A profile named "${clean}" already exists.`;
          }
          return '';
        }
      });

      if (!newName || newName.trim() === oldName) return;

      const cleanNewName = newName.trim();
      executeRename(oldName, cleanNewName);
    }

    function executeRename(oldName, cleanNewName) {
      // 1. Local Storage Migration
      const oldData = localStorage.getItem(`tip_gc_data_${oldName}`);
      if (oldData) {
        localStorage.setItem(`tip_gc_data_${cleanNewName}`, oldData);
        localStorage.removeItem(`tip_gc_data_${oldName}`);
      }

      const oldSheet = localStorage.getItem(`tip_gc_sheet_${oldName}`);
      if (oldSheet) {
        localStorage.setItem(`tip_gc_sheet_${cleanNewName}`, oldSheet);
        localStorage.removeItem(`tip_gc_sheet_${oldName}`);
      }

      // Passwords
      if (profilePasswords[oldName]) {
        profilePasswords[cleanNewName] = profilePasswords[oldName];
        delete profilePasswords[oldName];
        localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
      }

      // Favorites (Device-only)
      let favs = getFavoriteProfiles();
      if (favs.includes(oldName)) {
        favs = favs.map(u => (u === oldName ? cleanNewName : u));
        localStorage.setItem(STORAGE_KEY_FAVORITES, JSON.stringify(favs));
      }

      // Last Accessed (Device-only)
      try {
        const raw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
        if (raw) {
          const map = JSON.parse(raw);
          if (map[oldName] !== undefined) {
            map[cleanNewName] = map[oldName];
            delete map[oldName];
          } else {
            map[cleanNewName] = Date.now();
          }
          localStorage.setItem(STORAGE_KEY_LAST_ACCESSED, JSON.stringify(map));
        }
      } catch (e) {}

      // Unlocked sessions
      if (unlockedProfiles.includes(oldName)) {
        unlockedProfiles = unlockedProfiles.map(u => (u === oldName ? cleanNewName : u));
        try {
          sessionStorage.setItem(STORAGE_KEY_UNLOCKED, JSON.stringify(unlockedProfiles));
        } catch (e) {}
      }

      // In-memory & stored userProfiles: ensure oldName is removed and cleanNewName is present
      userProfiles = userProfiles.filter(u => u !== oldName);
      if (!userProfiles.includes(cleanNewName)) {
        userProfiles.push(cleanNewName);
      }
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));

      // Active user check
      const wasActive = (activeUser === oldName);
      if (wasActive) {
        activeUser = cleanNewName;
        localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
        if (activeUser && activeUser !== 'No Profile') {
          recordProfileAccess(activeUser);
        }
        updateProfileUrl();
      }

      // 2. Cloud Migration (Firebase) - Atomic Multi-Path Update
      if (firebaseDb) {
        try {
          const safeOld = oldName.replace(/[\.#\$\[\]]/g, '_');
          const safeNew = cleanNewName.replace(/[\.#\$\[\]]/g, '_');
          const validProfiles = userProfiles.filter(u => u !== 'No Profile' && u !== oldName);
          if (!validProfiles.includes(cleanNewName)) {
            validProfiles.push(cleanNewName);
          }

          // Read old keys to move them atomically in one multi-path update
          Promise.all([
            firebaseDb.ref(`tip_grade_calculator/data_${safeOld}`).once('value'),
            firebaseDb.ref(`tip_grade_calculator/sheet_${safeOld}`).once('value'),
            firebaseDb.ref(`tip_grade_calculator/last_accessed__global/${safeOld}`).once('value'),
            firebaseDb.ref(`tip_grade_calculator/passwords__global/${safeOld}`).once('value')
          ]).then(([dataSnap, sheetSnap, accessSnap, passSnap]) => {
            const updates = {
              _profiles: validProfiles,
              _lastSender: clientId,
              [`data_${safeOld}`]: null,
              [`sheet_${safeOld}`]: null,
              [`last_accessed__global/${safeOld}`]: null,
              [`passwords__global/${safeOld}`]: null
            };

            // Set new data
            if (dataSnap.exists()) {
              updates[`data_${safeNew}`] = dataSnap.val();
            } else if (oldData) {
              try { updates[`data_${safeNew}`] = JSON.parse(oldData); } catch (e) {}
            }

            // Set new sheet
            if (sheetSnap.exists()) {
              updates[`sheet_${safeNew}`] = sheetSnap.val();
            } else if (oldSheet) {
              try { updates[`sheet_${safeNew}`] = JSON.parse(oldSheet); } catch (e) {}
            }

            // Set password
            if (profilePasswords[cleanNewName]) {
              updates[`passwords__global/${safeNew}`] = profilePasswords[cleanNewName];
            } else if (passSnap.exists()) {
              updates[`passwords__global/${safeNew}`] = passSnap.val();
            }

            // Set last accessed
            if (accessSnap.exists()) {
              const val = accessSnap.val();
              updates[`last_accessed__global/${safeNew}`] = (val && typeof val === 'object')
                ? { user: cleanNewName, timestamp: val.timestamp || Date.now() }
                : { user: cleanNewName, timestamp: val };
            } else {
              updates[`last_accessed__global/${safeNew}`] = { user: cleanNewName, timestamp: Date.now() };
            }

            return firebaseDb.ref('tip_grade_calculator').update(updates);
          }).catch(err => {
            console.warn("Cloud rename error:", err);
            firebaseDb.ref('tip_grade_calculator').update({
              _profiles: validProfiles,
              _lastSender: clientId,
              [`data_${safeOld}`]: null,
              [`sheet_${safeOld}`]: null
            });
          });
        } catch (err) {
          console.warn("Cloud rename error:", err);
        }
      }

      // 3. Re-render UI
      renderUserProfileDropdown();
      renderProfileModalList();
      updateProfileLockUI();
      if (wasActive) {
        loadUserData(activeUser);
        loadSheetData();
      }
    }

    function deleteProfileFromCloud(user) {
      if (!firebaseDb || !user || user === 'No Profile') return;
      try {
        const safeUser = user.replace(/[\.#\$\[\]]/g, '_');
        delete profilePasswords[user];
        localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
        const validProfiles = userProfiles.filter(u => u !== 'No Profile' && u !== user);
        const updates = {
          [`data_${safeUser}`]: null,
          [`sheet_${safeUser}`]: null,
          [`passwords__global/${safeUser}`]: null,
          [`last_accessed__global/${safeUser}`]: null,
          _profiles: validProfiles,
          _lastSender: clientId
        };
        firebaseDb.ref('tip_grade_calculator').update(updates);
        // Also remove locally
        userProfiles = userProfiles.filter(u => u !== user);
        localStorage.removeItem(`tip_gc_data_${user}`);
        localStorage.removeItem(`tip_gc_sheet_${user}`);
        localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
      } catch (e) {
        console.warn("Cloud delete error:", e);
      }
    }

    function renderProfileModalList() {
      const listEl = document.getElementById('profile-modal-list');
      if (!listEl) return;

      listEl.innerHTML = '';
      if (!isCloudProfilesLoaded) {
        const loadingEl = document.createElement('div');
        loadingEl.className = 'profile-cloud-loading';
        loadingEl.id = 'profile-cloud-loading';
        loadingEl.setAttribute('role', 'status');
        loadingEl.setAttribute('aria-live', 'polite');
        loadingEl.innerHTML = `
          <span class="profile-cloud-spinner" aria-hidden="true"></span>
          <span>Loading profiles from cloud...</span>
        `;
        listEl.appendChild(loadingEl);
      }
      const selectableProfiles = userProfiles.filter(u => u !== 'No Profile');

      if (selectableProfiles.length === 0) {
        selectableProfiles.push('JeyCub');
      }

      // Sort profiles:
      // 1. Most recently accessed timestamp descending
      // 2. Alphabetical fallback
      selectableProfiles.sort((a, b) => {
        const aTime = getProfileLastAccessed(a) || 0;
        const bTime = getProfileLastAccessed(b) || 0;
        if (aTime !== bTime) {
          return bTime - aTime;
        }

        return a.localeCompare(b);
      });

      selectableProfiles.forEach(p => {
        const isLocked = !!getProfilePassword(p);
        const isActive = (p === activeUser);
        const lastAccessedTs = getProfileLastAccessed(p);
        const lastAccessedHtml = formatLastAccessed(lastAccessedTs);

        const row = document.createElement('div');
        row.className = `profile-modal-row ${isActive ? 'is-active' : ''}`;
        row.title = isActive ? `Profile '${p}' is currently active (Hold name to rename)` : `Click to load profile '${p}' (Hold name to rename)`;
        row.innerHTML = `
          <div class="col-name" style="cursor: pointer;">
            <div class="profile-name-text" title="${isLocked ? `Profile '${p}' is locked. Click to load.` : `Click to load. Hold to rename profile '${p}'.`}">
              <span class="profile-name-val">${p}</span>
            </div>
          </div>
          <div class="col-accessed" style="cursor: pointer;">
            ${lastAccessedHtml}
          </div>
          <div class="col-actions">
            <button type="button" class="profile-modal-item-lock ${isLocked ? 'is-locked' : 'is-unlocked'}" style="width: 26px; height: 26px; min-width: 26px; min-height: 26px; padding: 0;" title="${isLocked ? `Profile '${p}' is locked. Click to manage/unlock.` : `Profile '${p}' is not locked. Click to lock with password.`}">
              ${isLocked ? `
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>` : `
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0"/>
              </svg>`}
            </button>
            <button type="button" class="btn-icon-only profile-modal-item-delete" style="width: 26px; height: 26px; min-width: 26px; min-height: 26px; padding: 0;" title="Delete profile '${p}'">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-error)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
              </svg>
            </button>
          </div>
        `;

        const lockItemBtn = row.querySelector('.profile-modal-item-lock');
        if (lockItemBtn) {
          lockItemBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (isLocked) {
              if (p === activeUser) {
                closeProfilePromptModal();
                openLockModal();
              } else {
                selectProfileFromModal(p);
              }
            } else {
              // Not locked -> user wants to set password lock
              if (p === activeUser) {
                closeProfilePromptModal();
                openLockModal();
              } else {
                closeProfilePromptModal();
                switchProfileWithAuth(p);
                setTimeout(() => {
                  openLockModal();
                }, 150);
              }
            }
          });
        }

        // Hold to rename (press & hold ~500ms on name/row to rename; quick click/tap loads profile)
        let holdTimer = null;
        let isHoldTriggered = false;
        let startX = 0;
        let startY = 0;

        const nameTextEl = row.querySelector('.profile-name-text');

        function cancelHold() {
          if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
          }
          if (nameTextEl) {
            nameTextEl.classList.remove('is-holding-name');
          }
          row.classList.remove('is-holding');
        }

        function onPointerDown(e) {
          if (e.button !== undefined && e.button !== 0) return; // Only primary/left click or touch
          if (e.target.closest('.profile-modal-item-lock') || e.target.closest('.profile-modal-item-delete')) {
            return;
          }
          isHoldTriggered = false;
          startX = e.clientX;
          startY = e.clientY;

          if (nameTextEl) {
            nameTextEl.classList.add('is-holding-name');
          }
          row.classList.add('is-holding');

          holdTimer = setTimeout(() => {
            isHoldTriggered = true;
            cancelHold();
            try {
              if (navigator.vibrate) navigator.vibrate(50);
            } catch (_) {}
            handleRenameProfile(p);
          }, 500);
        }

        function onPointerMove(e) {
          if (!holdTimer) return;
          const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
          if (dist > 8) {
            cancelHold();
          }
        }

        row.addEventListener('pointerdown', onPointerDown);
        row.addEventListener('pointermove', onPointerMove);
        row.addEventListener('pointerup', cancelHold);
        row.addEventListener('pointercancel', cancelHold);
        row.addEventListener('pointerleave', cancelHold);
        row.addEventListener('contextmenu', (e) => {
          if (isHoldTriggered) e.preventDefault();
        });

        // Clicking anywhere on the row (including the name) loads the profile,
        // UNLESS the long-press/hold timer just triggered a rename!
        row.addEventListener('click', (e) => {
          if (isHoldTriggered) {
            isHoldTriggered = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          selectProfileFromModal(p);
        });

        const deleteBtn = row.querySelector('.profile-modal-item-delete');
        if (deleteBtn) {
          deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (getProfilePassword(p)) {
              showCustomAlert({
                title: 'Profile Locked',
                subtitle: 'Password protection active',
                iconBg: 'rgba(245, 158, 11, 0.15)',
                iconColor: 'var(--color-warning)',
                iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
                htmlContent: `<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Profile <strong style="color:var(--text-primary);">&quot;${p}&quot;</strong> is locked. Click the padlock icon to unlock before deleting.</p>`
              });
              return;
            }
            const shouldDelete = await showCustomConfirm({
              title: 'Delete Profile?',
              subtitle: 'This action cannot be undone',
              iconBg: 'rgba(239, 68, 68, 0.15)',
              iconColor: 'var(--color-error)',
              iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>',
              htmlContent: `<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Delete profile <strong style="color:var(--text-primary);">&quot;${p}&quot;</strong> and all of its saved data?</p>`,
              confirmText: 'Delete Profile',
              cancelText: 'Cancel',
              confirmClass: 'btn-confirm-danger'
            });
            if (shouldDelete) {
              deleteProfileFromCloud(p);
              localStorage.removeItem(`tip_gc_data_${p}`);
              localStorage.removeItem(`tip_gc_sheet_${p}`);
              const curFavs = getFavoriteProfiles().filter(u => u !== p);
              localStorage.setItem(STORAGE_KEY_FAVORITES, JSON.stringify(curFavs));
              try {
                const raw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
                if (raw) {
                  const map = JSON.parse(raw);
                  delete map[p];
                  localStorage.setItem(STORAGE_KEY_LAST_ACCESSED, JSON.stringify(map));
                }
              } catch (err) {}

              userProfiles = userProfiles.filter(u => u !== p);
              localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
              if (activeUser === p) {
                activeUser = userProfiles.includes('JeyCub') ? 'JeyCub' : (userProfiles.find(u => u !== 'No Profile') || 'No Profile');
                localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
                recordProfileAccess(activeUser);
                updateProfileUrl();
                loadUserData(activeUser);
                loadSheetData();
              }
              renderUserProfileDropdown();
              renderProfileModalList();
            }
          });
        }
        listEl.appendChild(row);
      });
    }

    function openProfilePromptModal() {
      const modal = document.getElementById('profile-prompt-modal');
      if (!modal) return;

      renderProfileModalList();

      modal.style.display = 'flex';
      setTimeout(() => {
        modal.classList.add('open');
        const isTouchMobile = window.innerWidth <= 768 || ('ontouchstart' in window) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
        if (!isTouchMobile) {
          const input = document.getElementById('modal-new-profile-input');
          if (input) {
            input.focus();
            input.select();
          }
        }
      }, 60);
    }

    function closeProfilePromptModal() {
      const modal = document.getElementById('profile-prompt-modal');
      if (!modal) return;
      modal.classList.remove('open');
      setTimeout(() => {
        modal.style.display = 'none';
      }, 250);
    }

    function showCustomConfirm({
      title = 'Confirm',
      subtitle = '',
      iconSvg = '',
      iconBg = 'rgba(249, 115, 22, 0.15)',
      iconColor = 'var(--accent-primary)',
      htmlContent = '',
      confirmText = 'Confirm',
      cancelText = 'Cancel',
      confirmClass = 'btn-confirm-primary',
      showCancel = true
    } = {}) {
      return new Promise((resolve) => {
        const modal = document.getElementById('app-confirm-modal');
        if (!modal) {
          resolve(confirm(title + (subtitle ? '\n\n' + subtitle : '')));
          return;
        }

        const iconEl = document.getElementById('app-confirm-modal-icon');
        const titleEl = document.getElementById('app-confirm-modal-title');
        const subtitleEl = document.getElementById('app-confirm-modal-subtitle');
        const contentEl = document.getElementById('app-confirm-modal-content');
        const confirmBtn = document.getElementById('app-confirm-modal-confirm');
        const cancelBtn = document.getElementById('app-confirm-modal-cancel');
        const closeBtn = document.getElementById('app-confirm-modal-close');

        if (iconEl) {
          iconEl.style.background = iconBg;
          iconEl.style.color = iconColor;
          iconEl.innerHTML = iconSvg || `
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          `;
        }

        if (titleEl) titleEl.textContent = title;
        if (subtitleEl) {
          subtitleEl.textContent = subtitle;
          subtitleEl.style.display = subtitle ? 'block' : 'none';
        }
        if (contentEl) {
          contentEl.innerHTML = htmlContent;
        }

        if (confirmBtn) {
          confirmBtn.textContent = confirmText;
          confirmBtn.className = `btn btn-sm ${confirmClass}`;
        }

        if (cancelBtn) {
          cancelBtn.textContent = cancelText;
          cancelBtn.style.display = showCancel ? 'inline-flex' : 'none';
        }

        let isDone = false;
        function finish(result) {
          if (isDone) return;
          isDone = true;
          modal.classList.remove('open');
          setTimeout(() => {
            modal.style.display = 'none';
          }, 220);
          cleanup();
          resolve(result);
        }

        function onConfirm() { finish(true); }
        function onCancel() { finish(false); }
        function onKeyDown(e) {
          if (e.key === 'Escape') {
            e.stopPropagation();
            finish(false);
          }
          if (e.key === 'Enter') {
            e.stopPropagation();
            finish(true);
          }
        }
        function onOverlayClick(e) {
          if (e.target === modal) finish(false);
        }

        function cleanup() {
          confirmBtn?.removeEventListener('click', onConfirm);
          cancelBtn?.removeEventListener('click', onCancel);
          closeBtn?.removeEventListener('click', onCancel);
          modal?.removeEventListener('click', onOverlayClick);
          document.removeEventListener('keydown', onKeyDown);
        }

        confirmBtn?.addEventListener('click', onConfirm);
        cancelBtn?.addEventListener('click', onCancel);
        closeBtn?.addEventListener('click', onCancel);
        modal?.addEventListener('click', onOverlayClick);
        document.addEventListener('keydown', onKeyDown);

        modal.style.display = 'flex';
        requestAnimationFrame(() => {
          modal.classList.add('open');
          confirmBtn?.focus();
        });
      });
    }

    function showCustomAlert({ title, subtitle, iconSvg, iconBg = 'rgba(249, 115, 22, 0.15)', iconColor = 'var(--accent-primary)', htmlContent, okText = 'OK' } = {}) {
      return showCustomConfirm({
        title,
        subtitle,
        iconSvg,
        iconBg,
        iconColor,
        htmlContent,
        confirmText: okText,
        showCancel: false
      });
    }

    let firebaseDb = null;
    let isCloudUpdating = false;
    let hasReceivedInitialCloudData = false;
    let isCloudProfilesLoaded = false;
    const clientId = 'client_' + Math.random().toString(36).substring(2, 11);
    let cloudSyncDebounceTimer = null;

    function initFirebase() {
      try {
        if (typeof firebase === 'undefined') {
          window.addEventListener('load', () => {
            initFirebase();
    setTimeout(() => { hasReceivedInitialCloudData = true; }, 3000);
          }, { once: true });
          return;
        }
        if (typeof firebase !== 'undefined') {
          setTimeout(() => {
            if (!isCloudProfilesLoaded) {
              isCloudProfilesLoaded = true;
              renderProfileModalList();
            }
          }, 12000);
          const config = {
            databaseURL: "https://jeycub-stardew-farm-calendar-default-rtdb.firebaseio.com/"
          };
          if (!firebase.apps.length) {
            firebase.initializeApp(config);
          }
          firebaseDb = firebase.database();

          // Listen for remote profile updates in Realtime Database
          firebaseDb.ref('tip_grade_calculator').on('value', snapshot => {
            isCloudProfilesLoaded = true;
            const cloudData = snapshot.val();
            if (cloudData && typeof cloudData === 'object') {
              // Ignore cloud updates triggered by THIS same browser window
              if (cloudData._lastSender === clientId) {
                return;
              }

              // Also do not destroy DOM if user is actively typing inside an input box in Calculator view
              const activeEl = document.activeElement;
              const isUserTypingInCalc = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT') && activeEl.closest('#calc-view-container');

              isCloudUpdating = true;
              let hasChanges = false;

              // Sync profiles list from cloud: _profiles is authoritative when present
              const cloudList = Array.isArray(cloudData._profiles)
                ? cloudData._profiles.filter(p => p && p !== 'No Profile' && p !== 'qs')
                : [];

              let finalProfiles = [];
              if (cloudList.length > 0) {
                finalProfiles = cloudList;
              } else {
                const discovered = [];
                Object.keys(cloudData).forEach(key => {
                  if (key.startsWith('data_') || key.startsWith('sheet_')) {
                    const u = key.replace(/^data_|^sheet_/, '');
                    if (u && u !== 'No Profile' && u !== 'qs' && !discovered.includes(u)) {
                      discovered.push(u);
                    }
                  }
                });
                finalProfiles = discovered;
              }

              const uniqueSet = new Set(finalProfiles);
              if (uniqueSet.size === 0) {
                uniqueSet.add('JeyCub');
              }
              userProfiles = ['No Profile', ...uniqueSet];
              localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));

              // Clean up local storage only for genuinely deleted profiles (no longer in userProfiles or cloud)
              const deletedLocals = Object.keys(localStorage).filter(k => k.startsWith('tip_gc_data_') || k.startsWith('tip_gc_sheet_'));
              deletedLocals.forEach(k => {
                const u = k.replace(/^tip_gc_data_|^tip_gc_sheet_/, '');
                if (u && !userProfiles.includes(u) && !cloudData[`data_${u}`] && !cloudData[`sheet_${u}`]) {
                  localStorage.removeItem(k);
                }
              });

              // Sync passwords from cloud authoritatively
              if (cloudData.hasOwnProperty('passwords__global')) {
                profilePasswords = (cloudData.passwords__global && typeof cloudData.passwords__global === 'object')
                  ? { ...cloudData.passwords__global }
                  : {};
                localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
              }

              // Sync last accessed timestamps from cloud
              if (cloudData.hasOwnProperty('last_accessed__global') && cloudData.last_accessed__global && typeof cloudData.last_accessed__global === 'object') {
                try {
                  const remoteAccess = cloudData.last_accessed__global;
                  const localRaw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
                  const localMap = localRaw ? JSON.parse(localRaw) : {};
                  let accessChanged = false;
                  Object.keys(remoteAccess).forEach(key => {
                    const entry = remoteAccess[key];
                    const targetUser = (entry && typeof entry === 'object' && entry.user) ? entry.user : key;
                    const remoteTs = (entry && typeof entry === 'object') ? Number(entry.timestamp) : Number(entry);
                    if (remoteTs > (Number(localMap[targetUser]) || 0)) {
                      localMap[targetUser] = remoteTs;
                      accessChanged = true;
                    }
                  });
                  if (accessChanged) {
                    localStorage.setItem(STORAGE_KEY_LAST_ACCESSED, JSON.stringify(localMap));
                    renderProfileModalList();
                  }
                } catch (e) {}
              }

              // Cache ALL grade data from Firebase to localStorage BEFORE any lock checks.
              // This ensures data is available to render after the user successfully unlocks
              // (important in incognito where localStorage starts empty).
              Object.keys(cloudData).forEach(key => {
                if (key.startsWith('data_')) {
                  const u = key.replace('data_', '');
                  localStorage.setItem(`tip_gc_data_${u}`, JSON.stringify(cloudData[key]));
                  if (u === activeUser && !isUserTypingInCalc) hasChanges = true;
                } else if (key.startsWith('sheet_')) {
                  const u = key.replace('sheet_', '');
                  localStorage.setItem(`tip_gc_sheet_${u}`, JSON.stringify(cloudData[key]));
                  if (u === activeUser) hasChanges = true;
                }
              });

              // Check if active profile became locked and is not authenticated
              // (runs AFTER data is cached so unlock callback can read it)
              if (activeUser !== 'No Profile' && !isProfileAuthenticated(activeUser)) {
                const targetLockedUser = activeUser;
                activeUser = 'No Profile';
                localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
                updateProfileUrl();
                renderUserProfileDropdown();
                renderProfileModalList();
                updateProfileLockUI();
                loadUserData('No Profile');
                loadSheetData();
                promptProfilePassword(targetLockedUser, () => {
                  activeUser = targetLockedUser;
                  localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
                  updateProfileUrl();
                  renderUserProfileDropdown();
                  renderProfileModalList();
                  updateProfileLockUI();
                  loadUserData(activeUser);
                  loadSheetData();
                }, () => {
                  activeUser = 'No Profile';
                  localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
                  updateProfileUrl();
                  renderUserProfileDropdown();
                  renderProfileModalList();
                  updateProfileLockUI();
                  loadUserData(activeUser);
                  loadSheetData();
                  openProfilePromptModal();
                });
                // Remote apply is synchronous, so release the guard immediately.
                // (A delayed reset used to silently drop real user edits made right after a sync.)
                isCloudUpdating = false;
                return;
              }

              localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
              renderUserProfileDropdown();
              renderProfileModalList();
              updateProfileLockUI();

              if (hasChanges && !isUserTypingInCalc) {
                loadUserData(activeUser);
                loadSheetData();
              }
              isCloudUpdating = false;
              hasReceivedInitialCloudData = true;
              setCloudStatus(true);
            } else {
              renderProfileModalList();
            }
          }, err => {
            // Listener was rejected (e.g. Firebase security rules deny access)
            console.warn("Firebase listener cancelled:", err);
            isCloudProfilesLoaded = true;
            hasReceivedInitialCloudData = true;
            renderProfileModalList();
            setCloudStatus(false, err);
          });

          // Dedicated real-time listener for last accessed profile timestamps across devices
          firebaseDb.ref('tip_grade_calculator/last_accessed__global').on('value', accessSnap => {
            const remoteMap = accessSnap.val();
            if (remoteMap && typeof remoteMap === 'object') {
              try {
                const localRaw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
                const localMap = localRaw ? JSON.parse(localRaw) : {};
                let changed = false;

                Object.keys(remoteMap).forEach(key => {
                  const entry = remoteMap[key];
                  let targetUser = key;
                  let remoteTs = 0;
                  if (entry && typeof entry === 'object') {
                    targetUser = entry.user || key;
                    remoteTs = Number(entry.timestamp) || 0;
                  } else {
                    remoteTs = Number(entry) || 0;
                    if (!userProfiles.includes(targetUser)) {
                      const matched = userProfiles.find(p => p.replace(/[\.#\$\[\]]/g, '_') === key);
                      if (matched) targetUser = matched;
                    }
                  }

                  if (remoteTs > (Number(localMap[targetUser]) || 0)) {
                    localMap[targetUser] = remoteTs;
                    changed = true;
                  }
                });

                // Also upload local timestamps that are newer or missing from cloud (e.g. from PC to phone)
                const updates = {};
                let needsUpload = false;
                Object.keys(localMap).forEach(u => {
                  const localTs = Number(localMap[u]) || 0;
                  const sUser = u.replace(/[\.#\$\[\]]/g, '_');
                  const remoteEntry = remoteMap[sUser];
                  const remoteTs = (remoteEntry && typeof remoteEntry === 'object')
                    ? (Number(remoteEntry.timestamp) || 0)
                    : (Number(remoteEntry) || 0);

                  if (localTs > remoteTs) {
                    updates[`tip_grade_calculator/last_accessed__global/${sUser}`] = {
                      user: u,
                      timestamp: localTs
                    };
                    needsUpload = true;
                  }
                });

                if (needsUpload && firebaseDb) {
                  firebaseDb.ref().update(updates).catch(e => console.warn("Failed seeding local access timestamps to cloud:", e));
                }

                if (changed) {
                  localStorage.setItem(STORAGE_KEY_LAST_ACCESSED, JSON.stringify(localMap));
                  renderProfileModalList();
                }
              } catch (e) {
                console.warn("Failed to process cloud last_accessed:", e);
              }
            } else {
              // Firebase last_accessed__global is empty: seed all existing local timestamps to cloud
              try {
                const localRaw = localStorage.getItem(STORAGE_KEY_LAST_ACCESSED);
                if (localRaw) {
                  const localMap = JSON.parse(localRaw);
                  const updates = {};
                  let needsUpload = false;
                  Object.keys(localMap).forEach(u => {
                    const localTs = Number(localMap[u]) || 0;
                    if (localTs > 0) {
                      const sUser = u.replace(/[\.#\$\[\]]/g, '_');
                      updates[`tip_grade_calculator/last_accessed__global/${sUser}`] = {
                        user: u,
                        timestamp: localTs
                      };
                      needsUpload = true;
                    }
                  });
                  if (needsUpload && firebaseDb) {
                    firebaseDb.ref().update(updates).catch(e => console.warn("Initial seeding of access timestamps error:", e));
                  }
                }
              } catch (e) {}
            }
          });

          // Dedicated real-time listener for password changes across devices
          firebaseDb.ref('tip_grade_calculator/passwords__global').on('value', passSnap => {
            const remotePasswords = passSnap.val();
            if (remotePasswords && typeof remotePasswords === 'object') {
              profilePasswords = { ...remotePasswords };
            } else {
              profilePasswords = {};
            }
            localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(profilePasswords));
            renderProfileModalList();
            updateProfileLockUI();

            // If active profile became locked and is not authenticated on this device, lock it down
            if (activeUser !== 'No Profile' && !isProfileAuthenticated(activeUser)) {
              const targetLockedUser = activeUser;
              activeUser = 'No Profile';
              localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
              updateProfileUrl();
              renderUserProfileDropdown();
              renderProfileModalList();
              updateProfileLockUI();
              loadUserData('No Profile');
              loadSheetData();
              promptProfilePassword(targetLockedUser, () => {
                activeUser = targetLockedUser;
                localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
                updateProfileUrl();
                renderUserProfileDropdown();
                renderProfileModalList();
                updateProfileLockUI();
                loadUserData(activeUser);
                loadSheetData();
              }, () => {
                activeUser = 'No Profile';
                localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
          if (activeUser && activeUser !== 'No Profile') {
            recordProfileAccess(activeUser);
          }
                updateProfileUrl();
                renderUserProfileDropdown();
                renderProfileModalList();
                updateProfileLockUI();
                loadUserData(activeUser);
                loadSheetData();
                openProfilePromptModal();
              });
            }
          });
        }
      } catch (e) {
        console.warn("Firebase initialization warning:", e);
      }
    }

    // Shows a small banner when cloud sync is failing, so data silently staying
    // on one device is no longer invisible.
    function setCloudStatus(ok, err) {
      let banner = document.getElementById('cloud-sync-banner');
      if (ok) {
        if (banner) banner.remove();
        return;
      }
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'cloud-sync-banner';
        banner.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:9999;max-width:calc(100vw - 24px);padding:0.45rem 0.8rem;border-radius:10px;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.5);color:#fca5a5;font-size:0.7rem;font-weight:700;text-align:center;backdrop-filter:blur(6px);';
        document.body.appendChild(banner);
      }
      const reason = err && /permission/i.test(String(err.code || err.message || err)) ? 'permission denied by Firebase rules' : 'connection error';
      banner.textContent = `⚠️ Cloud sync offline (${reason}). Changes are saved on this device only.`;
    }

    // One debounce timer per key, so a sheet save and a calculator save made close
    // together no longer cancel each other.
    const cloudSyncTimers = {};

    function syncToCloud(type, user, data) {
      if (isTemporaryMode || !firebaseDb || !user || user === 'No Profile' || isCloudUpdating || !hasReceivedInitialCloudData) return;
      const safeUser = user.replace(/[\.#\$\[\]]/g, '_');
      const key = `${type}_${safeUser}`;
      clearTimeout(cloudSyncTimers[key]);
      cloudSyncTimers[key] = setTimeout(() => {
        delete cloudSyncTimers[key];
        // Single atomic write: data + profile list + sender tag land together, so this
        // window's own listener sees _lastSender === clientId and ignores the echo.
        const updates = {
          [key]: data,
          _profiles: userProfiles.filter(u => u !== 'No Profile'),
          _lastSender: clientId
        };
        firebaseDb.ref('tip_grade_calculator').update(updates)
          .then(() => setCloudStatus(true))
          .catch(e => {
            console.warn("Cloud sync error:", e);
            setCloudStatus(false, e);
          });
      }, 400);
    }

    function saveUserData() {
      if (isTemporaryMode) return;
      if (!activeUser || activeUser === 'No Profile') return;
      const validProfiles = userProfiles.filter(u => u !== 'No Profile');
      localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(validProfiles));

      const categoryEls = [...document.querySelectorAll('.category')];
      const categoriesData = categoryEls.map(cat => {
        const name = cat.querySelector('.cat-name').value;
        const weight = parseFloat(cat.querySelector('.cat-weight').value) || 0;
        const items = [...cat.querySelectorAll('.item-row')].map(row => {
          return {
            score: row.querySelector('.item-score').value,
            total: row.querySelector('.item-total').value
          };
        });
        return { name, weight, items };
      });

      const userData = {
        mode: currentMode(),
        prevGrade: prevGradeEl.value,
        examScore: examScoreEl.value,
        examTotal: examTotalEl.value,
        targetEq: targetEqEl.value,
        categories: categoriesData
      };

      const storageKey = `tip_gc_data_${activeUser}`;
      localStorage.setItem(storageKey, JSON.stringify(userData));
      syncToCloud('data', activeUser, userData);
      triggerSaveToast();
    }

    function loadUserData(username) {
      if (isTemporaryMode && username !== tempBackupActiveUser) {
        disableTemporaryMode(false);
      }
      activeUser = username || 'No Profile';
      if (typeof loadSheetData === "function") loadSheetData();

      localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);

      categoriesEl.innerHTML = '';
      categoryCount = 0;

      if (activeUser === 'No Profile') {
        updateModeUI();
        prevGradeEl.value = '';
        examScoreEl.value = '';
        examTotalEl.value = '50';
        addCategory('Assessment Tasks', 70);
        addCategory('Quizzes', 30);
        recomputeAll();
        return;
      }

      const storageKey = `tip_gc_data_${activeUser}`;
      const raw = localStorage.getItem(storageKey);

      if (!raw) {
        if (activeUser === 'JeyCub' || activeUser === 'Jacob') {
          document.getElementById('mode-term').checked = true;
          updateModeUI();
          prevGradeEl.value = '96.55';
          examScoreEl.value = '9';
          examTotalEl.value = '10';
          targetEqEl.value = '1.25';
          updateTargetSelectUI('1.25');
          addCategory('Assessment Tasks', 100);
          const firstCat = document.querySelector('.category');
          if (firstCat) {
            const row1 = firstCat.querySelector('.item-row');
            if (row1) {
              row1.querySelector('.item-score').value = '23';
              row1.querySelector('.item-total').value = '24';
            }
            addItem(firstCat);
            const rows = firstCat.querySelectorAll('.item-row');
            if (rows[1]) {
              rows[1].querySelector('.item-score').value = '1';
              rows[1].querySelector('.item-total').value = '1';
            }
            addItem(firstCat);
            const rows2 = firstCat.querySelectorAll('.item-row');
            if (rows2[2]) {
              rows2[2].querySelector('.item-score').value = '1';
              rows2[2].querySelector('.item-total').value = '1';
            }
            recomputeCategory(firstCat);
          }
          recomputeAll();
          saveUserData();
          return;
        }
        updateModeUI();
        prevGradeEl.value = '';
        examScoreEl.value = '';
        examTotalEl.value = '50';
        addCategory('Assessment Tasks', 70);
        addCategory('Quizzes', 30);
        recomputeAll();
        return;
      }

      try {
        const data = JSON.parse(raw);
        if (data.mode === 'prelim') {
          document.getElementById('mode-prelim').checked = true;
        } else {
          document.getElementById('mode-term').checked = true;
        }
        updateModeUI();

        if (data.prevGrade !== undefined && data.prevGrade !== '') {
          const pNum = parseFloat(data.prevGrade);
          prevGradeEl.value = !isNaN(pNum) ? pNum.toFixed(2) : data.prevGrade;
        } else {
          prevGradeEl.value = '';
        }
        examScoreEl.value = data.examScore || '';
        examTotalEl.value = data.examTotal !== undefined && data.examTotal !== '' ? data.examTotal : '50';
        if (data.targetEq) {
          targetEqEl.value = data.targetEq;
          updateTargetSelectUI(data.targetEq);
        } else {
          targetEqEl.value = '2.25';
          updateTargetSelectUI('2.25');
        }

        if (Array.isArray(data.categories) && data.categories.length > 0) {
          data.categories.forEach((c, idx) => {
            let displayName = (c && c.name !== undefined && c.name !== null) ? String(c.name).trim() : '';
            if (!displayName) {
              if (idx === 0) {
                displayName = 'Assessment Tasks';
              } else if (idx === 1) {
                displayName = 'Quizzes';
              } else {
                displayName = getNextCategoryName();
              }
            }

            const categoryEl = document.createElement('div');
            categoryEl.className = 'category';
            categoryEl.innerHTML = `
              <div class="cat-header">
                <input type="text" class="cat-name" placeholder="Category" value="${displayName}">
                <div class="cat-weight-wrapper" style="display: flex; align-items: center; gap: 0.2rem;">
                  <input type="number" class="cat-weight" value="${c.weight}" min="0" max="100" placeholder="W%">
                  <span style="font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">%</span>
                </div>
                <button class="btn btn-icon-only remove-category" title="Remove Category">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                </button>
              </div>
              <div class="items" style="display: flex; flex-direction: column; gap: 0.25rem;"></div>
              <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 0.15rem;">
                <button class="btn btn-sm btn-add-action add-item">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                  Add Item
                </button>
                <span class="avg" style="font-size: 0.75rem; font-weight: 700; color: var(--accent-primary); display: none;">Cat Avg: 0.00%</span>
              </div>
            `;
            categoriesEl.appendChild(categoryEl);
            const itemsContainer = categoryEl.querySelector('.items');

            if (Array.isArray(c.items) && c.items.length > 0) {
              c.items.forEach(it => {
                const row = document.createElement('div');
                row.className = 'item-row';
                row.innerHTML = `
                  <div class="item-inputs">
                    <input type="number" class="item-score" placeholder="Score" value="${it.score || ''}" min="0">
                    <span style="font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">/</span>
                    <input type="number" class="item-total" placeholder="Total" value="${it.total || ''}" min="0">
                  </div>
                  <span class="item-50">0.00%</span>
                  <button class="btn btn-icon-only remove-item" title="Remove Item">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                `;
                itemsContainer.appendChild(row);
                recomputeCategory(categoryEl);
              });
            } else {
              addItem(categoryEl);
            }
            recomputeCategory(categoryEl);
          });
        } else {
          addCategory('Assessment Tasks', 70);
          addCategory('Quizzes', 30);
        }

        recomputeAll();
      } catch (e) {
        addCategory('Assessment Tasks', 70);
        addCategory('Quizzes', 30);
        recomputeAll();
      }
      updateProfileLockUI();
    }

    // Theme Toggle and UI Event Handlers

    // Theme Toggle
    const themeToggleBtn = document.getElementById('theme-toggle');
    const htmlEl = document.documentElement;

    function updateThemeUI(theme, isUserManual = false) {
      try {
        htmlEl.setAttribute('data-theme', theme);
        if (isUserManual) {
          localStorage.setItem('tip_gc_theme', theme);
          localStorage.setItem('tip_gc_theme_explicit', 'true');
        }
        if (themeToggleBtn) {
          themeToggleBtn.setAttribute('title', theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode');
          themeToggleBtn.innerHTML = theme === 'dark'
            ? `<svg id="theme-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
              </svg>`
            : `<svg id="theme-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>`;
        }
      } catch (err) {
        console.error('Error updating theme UI:', err);
      }
    }

    function getSystemTheme() {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }

    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', (e) => {
        const currentTheme = htmlEl.getAttribute('data-theme') || getSystemTheme();
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        runDarkModeWipe(themeToggleBtn, () => {
          updateThemeUI(newTheme, true);
          const iconEl = document.getElementById('theme-icon');
          if (iconEl) {
            iconEl.classList.remove('hc-icon-crossfade');
            void iconEl.offsetWidth;
            iconEl.classList.add('hc-icon-crossfade');
          }
        });
      });
    }

    // Initialize saved theme or system theme on start
    const savedTheme = localStorage.getItem('tip_gc_theme');
    const isExplicit = localStorage.getItem('tip_gc_theme_explicit') === 'true';
    const initialTheme = (isExplicit && savedTheme) ? savedTheme : getSystemTheme();
    updateThemeUI(initialTheme, false);

    // React in real-time when system dark/light mode toggles
    if (window.matchMedia) {
      const colorSchemeMedia = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemThemeChange = (e) => {
        if (localStorage.getItem('tip_gc_theme_explicit') !== 'true') {
          updateThemeUI(e.matches ? 'dark' : 'light', false);
        }
      };
      if (colorSchemeMedia.addEventListener) {
        colorSchemeMedia.addEventListener('change', handleSystemThemeChange);
      } else if (colorSchemeMedia.addListener) {
        colorSchemeMedia.addListener(handleSystemThemeChange);
      }
    }

    // Auto-Hide Idle Chrome & Manual Pinch Zen Mode (both Calc and Sheet views, desktop and mobile)
    let sheetIdleTimer = null;
    const SHEET_IDLE_DELAY = 2800;
    let isManualZenMode = false;
    let lastZenToggleTime = 0;

    function isZenModeActive() {
      return isManualZenMode || document.body.classList.contains('sheet-idle-hide') || document.body.classList.contains('zen-mode');
    }

    function enterZenMode() {
      isManualZenMode = true;
      clearTimeout(sheetIdleTimer);
      document.body.classList.add('sheet-idle-hide', 'zen-mode');
      document.documentElement.classList.add('sheet-idle-hide', 'zen-mode');
    }

    function exitZenMode() {
      isManualZenMode = false;
      document.body.classList.remove('sheet-idle-hide', 'zen-mode');
      document.documentElement.classList.remove('sheet-idle-hide', 'zen-mode');
      clearTimeout(sheetIdleTimer);
      sheetIdleTimer = setTimeout(hideSheetChrome, SHEET_IDLE_DELAY);
    }

    function toggleZenMode() {
      const now = Date.now();
      if (now - lastZenToggleTime < 450) return;
      lastZenToggleTime = now;
      if (isZenModeActive()) {
        exitZenMode();
      } else {
        enterZenMode();
      }
    }

    function hideSheetChrome() {
      if (isManualZenMode) return;
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT')) return;
      if (document.querySelector('.profile-modal-overlay.open') || document.querySelector('#header-scheme-dropdown[open]') || document.querySelector('#sem-dropdown[open]') || document.querySelector('#year-dropdown[open]')) return;
      document.body.classList.add('sheet-idle-hide');
      document.documentElement.classList.add('sheet-idle-hide');
    }

    function showSheetChrome() {
      if (isManualZenMode) return;
      document.body.classList.remove('sheet-idle-hide');
      document.documentElement.classList.remove('sheet-idle-hide');
    }

    function isEventInsideCS(e) {
      if (!e) return false;
      const t = e.target;
      return !!(t && t.closest && (t.closest('#card-cs-section') || t.closest('#categories') || t.closest('#add-category') || t.closest('.add-category-wrapper')));
    }

    function resetSheetIdleTimer(e) {
      if (e) {
        // Multi-touch gestures (e.g. pinch) should never trigger standard idle chrome reveal
        if (e.touches && e.touches.length > 1) {
          return;
        }

        const type = e.type;

        // If in manual Zen Mode:
        if (isManualZenMode) {
          // Touching near the top or bottom edge of the screen allows revealing / exiting Zen mode
          if (type === 'click' || type === 'touchstart' || type === 'mousedown') {
            const clientY = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : null);
            if (clientY !== null && (clientY <= 45 || clientY >= window.innerHeight - 55)) {
              exitZenMode();
            }
          }
          return;
        }

        // If touching, clicking, or scrolling inside Class Standing (including Add Category, inputs, buttons, items)
        // NEVER show or trigger the bottom ribbon over user interactions!
        if (isEventInsideCS(e)) {
          if (type === 'scroll' || type === 'touchmove' || type === 'wheel') {
            hideSheetChrome();
            clearTimeout(sheetIdleTimer);
          }
          return;
        }

        // Tapping/clicking near bottom 70px (floating ribbon zone) or top 60px (navbar) always reveals chrome
        // ONLY if the interaction is outside Class Standing!
        const clientY = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : null);
        if (clientY !== null && (clientY <= 60 || clientY >= window.innerHeight - 70)) {
          showSheetChrome();
          clearTimeout(sheetIdleTimer);
          sheetIdleTimer = setTimeout(hideSheetChrome, SHEET_IDLE_DELAY);
          return;
        }
      }

      if (!isManualZenMode) {
        showSheetChrome();
        clearTimeout(sheetIdleTimer);
        sheetIdleTimer = setTimeout(hideSheetChrome, SHEET_IDLE_DELAY);
      }
    }

    let lastMouseClientX = null;
    let lastMouseClientY = null;

    window.addEventListener('mousemove', (e) => {
      if (isEventInsideCS(e)) return;
      if (e.clientY <= 60 || e.clientY >= window.innerHeight - 70) {
        showSheetChrome();
        resetSheetIdleTimer(e);
        return;
      }
      if (lastMouseClientX !== null && lastMouseClientY !== null) {
        const dx = e.clientX - lastMouseClientX;
        const dy = e.clientY - lastMouseClientY;
        if (dx * dx + dy * dy < 25) return; // ignore minor sensor jitter (< 5px)
      }
      lastMouseClientX = e.clientX;
      lastMouseClientY = e.clientY;
      resetSheetIdleTimer(e);
    }, { passive: true });

    ['mousedown', 'keydown', 'touchstart', 'touchmove', 'wheel', 'click'].forEach((evt) => {
      window.addEventListener(evt, resetSheetIdleTimer, { passive: true });
    });

    // Capture-phase scroll listener catches container scrolling (e.g. #categories)
    window.addEventListener('scroll', (e) => {
      if (isEventInsideCS(e)) {
        hideSheetChrome();
        clearTimeout(sheetIdleTimer);
        return;
      }
      resetSheetIdleTimer(e);
    }, { capture: true, passive: true });

    window.addEventListener('focusin', () => {
      showSheetChrome();
      clearTimeout(sheetIdleTimer);
    }, { passive: true });

    window.addEventListener('focusout', () => {
      resetSheetIdleTimer();
    }, { passive: true });

    // Hover on toolbar keeps it visible
    const appHeaderEl = document.querySelector('.app-header');
    if (appHeaderEl) {
      appHeaderEl.addEventListener('mouseenter', () => {
        showSheetChrome();
        clearTimeout(sheetIdleTimer);
      });
      appHeaderEl.addEventListener('mouseleave', () => { resetSheetIdleTimer(); });
    }

    // Arm auto-hide on page load
    resetSheetIdleTimer();

    function currentMode() {
      const checked = document.querySelector('input[name="mode"]:checked');
      return checked ? checked.value : 'term';
    }

    function updateModeUI() {
      const mode = currentMode();

      if (mode === 'prelim') {
        CS_WEIGHT = 0.5;
        EXAM_WEIGHT = 0.5;
        PREV_WEIGHT = 0.0;
        prevGradeRowEl.style.display = 'flex';
        const wrap = prevGradeRowEl.querySelector('.disguised-prev-input-wrap');
        if (wrap) wrap.style.display = 'none';
        let prelimNa = document.getElementById('prev-prelim-na');
        if (!prelimNa) {
          prelimNa = document.createElement('span');
          prelimNa.id = 'prev-prelim-na';
          prelimNa.className = 'prelim-na-badge';
          prelimNa.textContent = 'N/A';
          prelimNa.style.cssText = 'font-size: 0.85rem; font-weight: 700; color: var(--text-muted); cursor: pointer; user-select: none;';
          prelimNa.title = 'Click to switch Term Mode (Prelims / Midterms / Finals)';
          prelimNa.addEventListener('click', (e) => {
            e.stopPropagation();
            const pop = document.getElementById('weights-mode-popover');
            if (pop) {
              const isHidden = pop.style.display === 'none';
              pop.style.display = isHidden ? 'block' : 'none';
            }
          });
          prevGradeRowEl.appendChild(prelimNa);
        } else {
          prelimNa.textContent = 'N/A';
          prelimNa.style.display = 'inline';
        }
        mixPrevEl.style.display = 'none';
        if (mixExamCommaEl) mixExamCommaEl.style.display = 'none';

        mixCsEl.textContent = 'CS 50%';
        mixExamEl.textContent = 'Exam 50%';
        prevErrorEl.textContent = '';
        prevGradeEl.classList.remove('error-input');
      } else {
        CS_WEIGHT = 1 / 3;
        EXAM_WEIGHT = 1 / 3;
        PREV_WEIGHT = 1 / 3;
        prevGradeRowEl.style.display = 'flex';
        const wrap = prevGradeRowEl.querySelector('.disguised-prev-input-wrap');
        if (wrap) wrap.style.display = 'inline-flex';
        const prelimNa = document.getElementById('prev-prelim-na');
        if (prelimNa) prelimNa.style.display = 'none';

        mixPrevEl.style.display = 'inline';
        if (mixExamCommaEl) mixExamCommaEl.style.display = 'inline';

        mixCsEl.textContent = 'CS 33.3%';
        mixExamEl.textContent = 'Exam 33.3%';
        mixPrevEl.textContent = 'Prev 33.3%';
      }
    }

    function getPrevPercent(requireFilledForTerm) {
      const mode = currentMode();
      if (mode !== 'term') {
        prevErrorEl.textContent = '';
        prevGradeEl.classList.remove('error-input');
        return 0;
      }

      const raw = prevGradeEl.value.trim();
      if (raw === '' || isNaN(parseFloat(raw))) {
        if (requireFilledForTerm) {
          prevErrorEl.textContent = 'Previous term average is required for Midterms/Finals mode.';
          prevGradeEl.classList.add('error-input');
          return null;
        }
        return 0;
      }

      let val = parseFloat(raw);
      if (val < 0) val = 0;
      if (val > 100) val = 100;

      prevErrorEl.textContent = '';
      prevGradeEl.classList.remove('error-input');
      return val;
    }

    // ----- CATEGORY / ITEMS -----
    function getNextCategoryName() {
      const existingNames = new Set(
        Array.from(document.querySelectorAll('.category .cat-name'))
          .map(input => (input.value || '').trim())
      );
      let num = 1;
      while (existingNames.has(`Category ${num}`)) {
        num++;
      }
      return `Category ${num}`;
    }

    function addCategory(name = '', weight = 0) {
      const finalName = name || getNextCategoryName();
      const categoryEl = document.createElement('div');
      categoryEl.className = 'category';
      categoryEl.innerHTML = `
        <div class="cat-header">
          <input type="text" class="cat-name" placeholder="Category" value="${finalName}" title="Click to rename category">
          <div class="cat-weight-wrapper" style="display: flex; align-items: center; gap: 0.15rem;">
            <input type="number" class="cat-weight" value="${weight}" min="0" max="100" placeholder="W%">
            <span style="font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">%</span>
          </div>
          <button class="btn btn-icon-only remove-category" title="Remove Category">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
          </button>
        </div>
        <div class="items" style="display: flex; flex-direction: column; gap: 0.2rem;"></div>
        <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 0.1rem;">
          <button class="btn btn-sm btn-add-action add-item" style="padding: 0.12rem 0.4rem; font-size: 0.725rem;">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
            Add Item
          </button>
          <span class="avg" style="font-size: 0.75rem; font-weight: 700; color: var(--accent-primary); display: none;">Cat Avg: 0.00%</span>
        </div>
      `;
      categoriesEl.appendChild(categoryEl);
      categoryEl.classList.add('hc-expand-in');
      setTimeout(() => categoryEl.classList.remove('hc-expand-in'), 280);
      addItem(categoryEl);
      recomputeCategory(categoryEl);
      recomputeAll();
      saveUserData();
    }

    function addItem(categoryEl) {
      const itemsContainer = categoryEl.querySelector('.items');
      const row = document.createElement('div');
      row.className = 'item-row hc-expand-in';
      row.innerHTML = `
        <div class="item-inputs">
          <input type="number" class="item-score" placeholder="Score" min="0">
          <span style="font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">/</span>
          <input type="number" class="item-total" placeholder="Total" min="0">
        </div>
        <span class="item-50">0.00%</span>
        <button class="btn btn-icon-only remove-item" title="Remove Item">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      `;
      itemsContainer.appendChild(row);
      setTimeout(() => row.classList.remove('hc-expand-in'), 280);
      saveUserData();
    }

    function formatCompactPercent(val) {
      if (val === null || val === undefined || isNaN(val)) return '0.00%';
      const num = parseFloat(val);
      if (isNaN(num)) return '0.00%';
      return `${num.toFixed(2)}%`;
    }

    function recomputeCategory(categoryEl) {
      const weightInput = categoryEl.querySelector('.cat-weight');
      if (weightInput) fitNumberInputWidth(weightInput, '30');

      const itemRows = [...categoryEl.querySelectorAll('.item-row')];
      let sumPercent = 0;
      let itemCount = 0;

      itemRows.forEach(row => {
        const scoreInput = row.querySelector('.item-score');
        const totalInput = row.querySelector('.item-total');
        const display = row.querySelector('.item-50');

        if (scoreInput) fitNumberInputWidth(scoreInput, 'Score');
        if (totalInput) fitNumberInputWidth(totalInput, 'Total');

        const score = parseFloat(scoreInput.value);
        const total = parseFloat(totalInput.value);

        if (!isFinite(score) || !isFinite(total) || total <= 0) {
          if (display) display.textContent = '0.00%';
          return;
        }

        const itemPercent = (score / total) * 50 + 50;

        sumPercent += itemPercent;
        itemCount++;

        if (display) {
          display.textContent = formatCompactPercent(itemPercent);
        }
      });

      const finalAvg = itemCount ? (sumPercent / itemCount) : 0;
      categoryEl.dataset.avgPercent = finalAvg.toFixed(4);

      const avgLabel = categoryEl.querySelector('.avg');
      if (avgLabel) {
        avgLabel.textContent = `Cat Avg: ${formatCompactPercent(finalAvg)}`;
        avgLabel.style.display = itemRows.length > 1 ? 'inline' : 'none';
      }
    }

    function computeClassStanding() {
      const categoryEls = [...document.querySelectorAll('.category')];
      let sumWeights = 0;
      let weightedSum = 0;

      categoryEls.forEach(cat => {
        const weightInput = cat.querySelector('.cat-weight');
        const weight = parseFloat(weightInput.value) || 0;
        const avgPercent = parseFloat(cat.dataset.avgPercent || '0');

        sumWeights += weight;
        weightedSum += avgPercent * (weight / 100);
      });

      return weightedSum;
    }

    function computeExam() {
      const score = parseFloat(examScoreEl.value) || 0;
      const total = parseFloat(examTotalEl.value) || 0;
      let percent50 = 0;

      if (total > 0) {
        percent50 = (score / total) * 50 + 50;
      }

      return percent50;
    }

    function percentToEquivalence(pct) {
      if (pct === null || pct === undefined || isNaN(pct)) return '--';
      const rPct = Math.round(pct * 100) / 100;
      if (rPct >= 99) return '1.00';
      if (rPct >= 96) return '1.25';
      if (rPct >= 93) return '1.50';
      if (rPct >= 90) return '1.75';
      if (rPct >= 87) return '2.00';
      if (rPct >= 84) return '2.25';
      if (rPct >= 81) return '2.50';
      if (rPct >= 78) return '2.75';
      if (rPct >= 75) return '3.00';
      return '4.00';
    }

    function targetEqToCutoff(eq) {
      const e = parseFloat(eq);
      if (e === 1.00) return 99;
      if (e === 1.25) return 96;
      if (e === 1.50) return 93;
      if (e === 1.75) return 90;
      if (e === 2.00) return 87;
      if (e === 2.25) return 84;
      if (e === 2.50) return 81;
      if (e === 2.75) return 78;
      if (e === 3.00) return 75;
      return 75;
    }

    function computeFinal(csPercent, examPercent, prevPercent) {
      const mode = currentMode();
      let finalPercent = 0;

      if (mode === 'prelim') {
        finalPercent = csPercent * CS_WEIGHT + examPercent * EXAM_WEIGHT;
      } else {
        finalPercent = csPercent * CS_WEIGHT + examPercent * EXAM_WEIGHT + prevPercent * PREV_WEIGHT;
      }

      const eq = percentToEquivalence(finalPercent);
      return { finalPercent, eq };
    }

    function fitNumberInputWidth(input, defaultVal = '50') {
      if (!input) return;
      const isDesktop = window.innerWidth >= 768;
      const isItem = input.classList.contains('item-score') || input.classList.contains('item-total');
      const hasValue = input.value !== null && input.value !== undefined && input.value.trim() !== '';

      if (isItem) {
        if (hasValue) {
          // Numbers entered: snug and cozy to the slash without clipping
          const len = Math.max(input.value.trim().length, 1);
          const charW = isDesktop ? 14 : 10.5;
          const pad = isDesktop ? 22 : 18;
          const minW = isDesktop ? 36 : 28;
          const maxW = isDesktop ? 90 : 66;
          input.style.width = `${Math.min(maxW, Math.max(minW, Math.round(len * charW + pad)))}px`;
          input.scrollLeft = 0;
        } else {
          // Empty placeholder: keep Score and Total fully visible and comfortable, never broken
          const placeholder = input.placeholder || defaultVal;
          const len = Math.max(placeholder.length, 5);
          const charW = isDesktop ? 14 : 9.5;
          const pad = isDesktop ? 22 : 16;
          const minW = isDesktop ? 80 : 60;
          const maxW = isDesktop ? 100 : 75;
          input.style.width = `${Math.min(maxW, Math.max(minW, Math.round(len * charW + pad)))}px`;
          input.scrollLeft = 0;
        }
        return;
      }

      const val = input.value !== '' ? input.value : (input.placeholder || defaultVal);
      const len = Math.max(val.length, 1);
      const charW = isDesktop ? 14 : 9;
      const basePad = isDesktop ? 30 : 16;
      const minW = isDesktop ? (input.id === 'exam-score' ? 76 : 58) : (input.id === 'exam-score' ? 64 : 32);
      const maxW = isDesktop ? 120 : 76;
      input.style.width = `${Math.min(maxW, Math.max(minW, len * charW + basePad))}px`;
    }

    function recomputeAll() {
      fitNumberInputWidth(examScoreEl, 'Score');
      fitNumberInputWidth(examTotalEl, '50');
      fitNumberInputWidth(prevGradeEl, '86');
      document.querySelectorAll('.cat-weight').forEach(el => fitNumberInputWidth(el, '30'));
      document.querySelectorAll('.item-score').forEach(el => fitNumberInputWidth(el, 'Score'));
      document.querySelectorAll('.item-total').forEach(el => fitNumberInputWidth(el, 'Total'));

      // Check if any score box is filled in
      const scoreInputs = [...document.querySelectorAll('.item-score')];
      const hasItemScore = scoreInputs.some(input => input.value.trim() !== '' && !isNaN(parseFloat(input.value)));
      const hasExamScore = examScoreEl.value.trim() !== '' && !isNaN(parseFloat(examScoreEl.value));
      const hasPrevScore = currentMode() === 'term' && prevGradeEl.value.trim() !== '' && !isNaN(parseFloat(prevGradeEl.value));

      const hasAnyScore = hasItemScore || hasExamScore || hasPrevScore;

      const csPercent = computeClassStanding();
      updateWeightProgressAndEmptyState();
      const examPercentVal = computeExam();
      const examPercent = examPercentVal === null ? 0 : examPercentVal;
      const prevPercentVal = getPrevPercent(false);
      const prevPercent = prevPercentVal == null ? 0 : prevPercentVal;

      const csText = hasItemScore ? formatCompactPercent(csPercent) : '0.00%';
      setOdometerValue(resCsEl, csText);
      setOdometerValue(resExamEl, hasExamScore ? formatCompactPercent(examPercent) : '--');

      if (!hasAnyScore) {
        setOdometerValue(resFinalEl, '--');
        resEqEl.textContent = 'Grade: --';
        resEqEl.dataset.prevEq = '--';
        resEqEl.classList.remove('is-deans-list');
        resEqEl.style.background = 'rgba(255, 255, 255, 0.08)';
        resEqEl.style.color = 'var(--text-muted)';
        resEqEl.style.boxShadow = 'none';
        return;
      }

      // If at least one score is entered, calculate grade
      const effectiveExamPercent = examPercentVal === null ? (hasItemScore ? csPercent : 0) : examPercent;
      const { finalPercent, eq } = computeFinal(csPercent, effectiveExamPercent, prevPercent);

      setOdometerValue(resFinalEl, formatCompactPercent(finalPercent));
      const prevEq = resEqEl.dataset.prevEq;
      const isDeans = eq === '1.00' || eq === '1.25' || eq === '1.50';
      const wasDeans = prevEq === '1.00' || prevEq === '1.25' || prevEq === '1.50';
      if (prevEq && prevEq !== eq && prevEq !== '--') {
        animateTextDecode(resEqEl, `Grade: ${eq}`, 'Grade: ');
        if (isDeans && !wasDeans) {
          triggerLiquidSlosh(resEqEl);
        } else {
          triggerPulseConfirm(resEqEl);
        }
      } else {
        resEqEl.textContent = `Grade: ${eq}`;
      }
      resEqEl.dataset.prevEq = eq;
      resEqEl.classList.toggle('is-deans-list', isDeans);

      if (eq === '4.00' || eq === '5.00') {
        resEqEl.style.background = 'var(--color-error-bg)';
        resEqEl.style.color = 'var(--color-error)';
        resEqEl.style.boxShadow = 'none';
      } else if (!isDeans) {
        resEqEl.style.background = 'var(--accent-primary)';
        resEqEl.style.color = '#fff';
        resEqEl.style.boxShadow = '0 4px 12px var(--accent-glow)';
      } else {
        resEqEl.style.background = '';
        resEqEl.style.color = '';
        resEqEl.style.boxShadow = '';
      }
    }

    async function computeMinimumExamNeeded() {
      const computeBtn = document.getElementById('compute');
      if (computeBtn) {
        computeBtn.classList.remove('computing');
        void computeBtn.offsetWidth; // Trigger reflow to restart animation reliably
        computeBtn.classList.add('computing');
        setTimeout(() => computeBtn.classList.remove('computing'), 350);
      }

      examScoreEl.classList.remove('green');
      examScoreEl.classList.remove('score-computed-highlight');
      examTotalEl.classList.remove('error-input');

      // 1. Verify Category Weights sum to exactly 100%
      const categoryEls = [...document.querySelectorAll('.category')];
      let sumWeights = 0;
      categoryEls.forEach(cat => {
        const weightInput = cat.querySelector('.cat-weight');
        weightInput.classList.remove('error-input');
        sumWeights += parseFloat(weightInput.value) || 0;
      });

      if (!categoryEls.length) {
        summaryEl.textContent = 'Add at least one Class Standing category using + Add Category below.';
        showCraftToast('Add a Class Standing category first (+ Add Category)', 'error');
        return;
      }

      if (Math.abs(sumWeights - 100) >= 0.001) {
        categoryEls.forEach(cat => {
          const wInp = cat.querySelector('.cat-weight');
          wInp.classList.add('error-input');
          triggerInlineShake(wInp);
        });
        if (computeBtn) triggerInlineShake(computeBtn);
        const diff = 100 - sumWeights;
        const fixAction = diff > 0
          ? `add ${diff.toFixed(0)}% more`
          : `reduce by ${Math.abs(diff).toFixed(0)}%`;
        summaryEl.textContent = `Category weights total ${sumWeights.toFixed(0)}% — ${fixAction} to reach 100%.`;
        showCraftToast(`Weights at ${sumWeights.toFixed(0)}% — ${fixAction} to hit 100%`, 'error');
        return;
      }

      const csPercent = computeClassStanding();
      const prevPercentVal = getPrevPercent(true);
      const mode = currentMode();

      if (mode === 'term' && prevPercentVal === null) {
        triggerInlineShake(prevGradeEl);
        if (computeBtn) triggerInlineShake(computeBtn);
        summaryEl.textContent = 'Enter your Prev. average % (e.g. 86) to compute your target exam score.';
        showCraftToast('Enter Prev. average % (e.g. 86) first', 'error');
        return;
      }

      const prevPercent = mode === 'term' ? prevPercentVal : 0;
      const targetEq = targetEqEl.value;
      const targetPct = targetEqToCutoff(targetEq);
      const total = parseFloat(examTotalEl.value);

      if (!isFinite(total) || total <= 0) {
        examTotalEl.classList.add('error-input');
        triggerInlineShake(examTotalEl);
        if (computeBtn) triggerInlineShake(computeBtn);
        summaryEl.textContent = 'Set Exam Total above 0 (e.g. 50 or 100) so the minimum score can be calculated.';
        showCraftToast('Set Exam Total above 0 (e.g. 50) first', 'error');
        return;
      }

      let neededExam50;
      if (mode === 'prelim') {
        neededExam50 = (targetPct - csPercent * CS_WEIGHT) / EXAM_WEIGHT;
      } else {
        neededExam50 = (targetPct - prevPercent * PREV_WEIGHT - csPercent * CS_WEIGHT) / EXAM_WEIGHT;
      }

      const examMin = 50;
      const examMax = 100;

      if (neededExam50 <= examMin) {
        examScoreEl.value = '0.00';
        examScoreEl.classList.add('green');
        recomputeAll();
        summaryEl.textContent = '';
        saveUserData();
        triggerLiquidSlosh(resEqEl);

        showPeakEndCard({
          hero: `Target ${targetEq} Met!`,
          sub: 'Your Class Standing already locks in this target grade.',
          pill: `Min Exam Needed: 0.00 / ${total.toFixed(0)}`,
          okText: 'Done'
        });
        return;
      }
      if (neededExam50 > examMax) {
        showCustomAlert({
          title: `Target ${targetEq} Unreachable`,
          subtitle: `Requires more than 100% on the exam`,
          iconBg: 'rgba(239, 68, 68, 0.15)',
          iconColor: 'var(--color-error)',
          iconSvg: `
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
          `,
          htmlContent: `
            <p style="margin: 0; font-size: 0.85rem; color: var(--text-secondary); line-height: 1.45;">
              Target <strong style="color: var(--accent-primary);">${targetEq}</strong> (${targetPct}%) cannot be reached even with a perfect 100% exam score.
            </p>
          `,
          okText: 'Understood'
        });
        saveUserData();
        return;
      }

      const neededScore = ((neededExam50 - 50) / 50) * total;
      const clampedScore = Math.min(Math.max(neededScore, 0), total);

      // Verify and guarantee that the formatted 2-decimal score meets the target equivalence
      let scoreVal = parseFloat(clampedScore.toFixed(2));
      let examPctVal = (scoreVal / total) * 50 + 50;
      let finalPctCheck = (mode === 'prelim')
        ? (csPercent * CS_WEIGHT + examPctVal * EXAM_WEIGHT)
        : (csPercent * CS_WEIGHT + examPctVal * EXAM_WEIGHT + prevPercent * PREV_WEIGHT);

      if (percentToEquivalence(finalPctCheck) !== targetEq && scoreVal < total) {
        scoreVal = Math.min(total, parseFloat((scoreVal + 0.01).toFixed(2)));
      }

      examScoreEl.value = scoreVal.toFixed(2);
      examScoreEl.classList.add('green');
      examScoreEl.classList.remove('score-computed-highlight');
      void examScoreEl.offsetWidth; // Trigger reflow
      examScoreEl.classList.add('score-computed-highlight');
      setTimeout(() => examScoreEl.classList.remove('score-computed-highlight'), 550);

      recomputeAll();
      summaryEl.textContent = '';
      saveUserData();
      if (computeBtn) flashButtonCheckmark(computeBtn, 'Compute Minimum');
      triggerPulseConfirm(resEqEl);
      showCraftToast(`Min exam for ${targetEq}: ${scoreVal.toFixed(2)} / ${total.toFixed(0)}`, 'success');
    }

    // ----- TEMPORARY MODE ENGINE -----
    let isTemporaryMode = false;
    let tempBackupActiveUser = null;
    let tempBackupUserData = null;
    let tempBackupSheetData = null;

    function enableTemporaryMode() {
      if (isTemporaryMode) return;
      isTemporaryMode = true;

      // Backup clean state in memory
      tempBackupActiveUser = activeUser;
      tempBackupUserData = localStorage.getItem(`tip_gc_data_${activeUser}`);
      tempBackupSheetData = userSheetData ? JSON.stringify(userSheetData) : null;

      updateTemporaryModeUI();

      showCustomAlert({
        title: 'Temporary Mode Active',
        subtitle: 'Sandbox / Simulation Mode',
        iconBg: 'rgba(245, 158, 11, 0.15)',
        iconColor: '#f59e0b',
        iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22h14M5 2h14M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/></svg>',
        htmlContent: `
          <p style="margin: 0; font-size: 0.85rem; color: var(--text-secondary); line-height: 1.5;">
            You are now in <strong style="color: #fbbf24;">Temporary Mode</strong>.
          </p>
          <ul style="margin: 0.5rem 0 0; padding-left: 1.1rem; font-size: 0.8rem; color: var(--text-muted); line-height: 1.55;">
            <li>Experiment freely with grades in the Calculator or GWA Sheet.</li>
            <li><strong>Edits will NOT be saved</strong> to your profile or cloud storage.</li>
            <li>Refreshing or switching profiles will immediately <strong>reset and remove</strong> all changes.</li>
          </ul>
        `,
        okText: 'Start Testing'
      });
    }

    function disableTemporaryMode(restoreBackup = true) {
      if (!isTemporaryMode) return;
      isTemporaryMode = false;

      if (restoreBackup) {
        if (typeof loadUserData === 'function') loadUserData(activeUser);
        if (typeof loadSheetData === 'function') loadSheetData();
      }

      tempBackupUserData = null;
      tempBackupSheetData = null;
      tempBackupActiveUser = null;

      updateTemporaryModeUI();
    }

    function toggleTemporaryMode() {
      if (isTemporaryMode) {
        disableTemporaryMode(true);
      } else {
        enableTemporaryMode();
      }
    }

    function updateTemporaryModeUI() {
      const btn = document.getElementById('btn-temp-mode');
      const banner = document.getElementById('temp-mode-banner');
      if (isTemporaryMode) {
        document.body.classList.add('temp-mode-active');
        document.documentElement.classList.add('temp-mode-active');
      } else {
        document.body.classList.remove('temp-mode-active');
        document.documentElement.classList.remove('temp-mode-active');
      }
      if (btn) {
        if (isTemporaryMode) {
          btn.classList.add('is-active');
          btn.title = 'Temporary Mode is Active! Click to exit and reset all changes.';
          const textSpan = btn.querySelector('.temp-mode-text');
          if (textSpan) textSpan.textContent = 'Temp: ON';
        } else {
          btn.classList.remove('is-active');
          btn.title = 'Temporary Mode: Edits are not saved and will reset on refresh or profile switch';
          const textSpan = btn.querySelector('.temp-mode-text');
          if (textSpan) textSpan.textContent = 'Temp Mode';
        }
      }
      if (banner) {
        banner.style.display = isTemporaryMode ? 'flex' : 'none';
      }
      updateTotalGwaDisplay();
    }

    // ----- EVENT LISTENERS -----
    const btnTempMode = document.getElementById('btn-temp-mode');
    if (btnTempMode) {
      btnTempMode.addEventListener('click', toggleTemporaryMode);
    }

    const btnExitTemp = document.getElementById('btn-exit-temp');
    if (btnExitTemp) {
      btnExitTemp.addEventListener('click', () => disableTemporaryMode(true));
    }

    document.getElementById('add-category').addEventListener('click', () => {
      addCategory();
    });

    categoriesEl.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('.remove-category');
      const removeItemBtn = e.target.closest('.remove-item');
      const addItemBtn = e.target.closest('.add-item');

      if (addItemBtn) {
        const categoryEl = addItemBtn.closest('.category');
        if (categoryEl) {
          addItem(categoryEl);
          recomputeCategory(categoryEl);
          recomputeAll();
          saveUserData();
        }
      } else if (removeItemBtn) {
        const row = removeItemBtn.closest('.item-row');
        const categoryEl = removeItemBtn.closest('.category');
        if (row && categoryEl) {
          collapseAndRemove(row, () => {
            recomputeCategory(categoryEl);
            recomputeAll();
            saveUserData();
          });
        }
      } else if (removeBtn) {
        const categoryEl = removeBtn.closest('.category');
        if (categoryEl) {
          collapseAndRemove(categoryEl, () => {
            recomputeAll();
            saveUserData();
          });
        }
      }
    });

    categoriesEl.addEventListener('input', (e) => {
      const categoryEl = e.target.closest('.category');
      if (categoryEl) {
        recomputeCategory(categoryEl);
        recomputeAll();
        saveUserData();
      }
    });

    examScoreEl.addEventListener('input', () => {
      examScoreEl.classList.remove('green');
      recomputeAll();
      saveUserData();
    });
    examTotalEl.addEventListener('input', () => {
      examScoreEl.classList.remove('green');
      examTotalEl.classList.remove('error-input');
      recomputeAll();
      saveUserData();
    });
    prevGradeEl.addEventListener('input', () => {
      prevGradeEl.classList.remove('error-input');
      prevErrorEl.textContent = '';
      recomputeAll();
      saveUserData();
    });
    prevGradeEl.addEventListener('blur', () => {
      const raw = prevGradeEl.value.trim();
      if (raw !== '' && !isNaN(parseFloat(raw))) {
        prevGradeEl.value = parseFloat(raw).toFixed(2);
        recomputeAll();
        saveUserData();
      }
    });
    window.addEventListener('resize', () => {
      recomputeAll();
      autoFitProfileLabel();
    });
    targetEqEl.addEventListener('change', () => {
      updateTargetSelectUI(targetEqEl.value);
      saveUserData();
      computeMinimumExamNeeded();
    });

    if (targetSelectDisplayEl && targetSelectOptionsEl) {
      targetSelectDisplayEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = targetSelectOptionsEl.classList.contains('show');
        if (isOpen) {
          targetSelectOptionsEl.classList.remove('show');
          targetSelectDisplayEl.classList.remove('open');
        } else {
          targetSelectOptionsEl.classList.add('show');
          targetSelectDisplayEl.classList.add('open');
        }
      });

      targetSelectOptionsEl.addEventListener('click', (e) => {
        const item = e.target.closest('.target-option-item');
        if (item) {
          const val = item.getAttribute('data-value');
          targetEqEl.value = val;
          updateTargetSelectUI(val);
          targetSelectOptionsEl.classList.remove('show');
          targetSelectDisplayEl.classList.remove('open');
          saveUserData();
          computeMinimumExamNeeded();
        }
      });

      document.addEventListener('click', (e) => {
        if (targetSelectWrapperEl && !targetSelectWrapperEl.contains(e.target)) {
          targetSelectOptionsEl.classList.remove('show');
          targetSelectDisplayEl.classList.remove('open');
        }
      });
    }

    // Disguised Prev Average & Mode Popover Toggle
    const prevGradeLabel = document.getElementById('prev-grade-label');
    const weightsModePopover = document.getElementById('weights-mode-popover');

    if (weightsModePopover) {
      if (prevGradeLabel) {
        prevGradeLabel.addEventListener('click', (e) => {
          e.stopPropagation();
          const isHidden = weightsModePopover.style.display === 'none';
          weightsModePopover.style.display = isHidden ? 'block' : 'none';
        });
      }

      document.getElementById('mode-prelim').addEventListener('click', () => {
        setTimeout(() => { if (weightsModePopover) weightsModePopover.style.display = 'none'; }, 160);
      });
      document.getElementById('mode-term').addEventListener('click', () => {
        setTimeout(() => { if (weightsModePopover) weightsModePopover.style.display = 'none'; }, 160);
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('#prev-grade-label') && !e.target.closest('#weights-mode-popover') && !e.target.closest('#prev-prelim-na')) {
          if (weightsModePopover) weightsModePopover.style.display = 'none';
        }
      });
    }

    document.getElementById('mode-prelim').addEventListener('change', () => {
      updateModeUI();
      recomputeAll();
      saveUserData();
    });
    document.getElementById('mode-term').addEventListener('change', () => {
      updateModeUI();
      recomputeAll();
      saveUserData();
    });

    document.getElementById('compute').addEventListener('click', () => {
      computeMinimumExamNeeded();
    });

    // Profile Switcher Events
    const btnProfileSelector = document.getElementById('btn-profile-selector');
    if (btnProfileSelector) {
      btnProfileSelector.addEventListener('click', (e) => {
        e.preventDefault();
        openProfilePromptModal();
      });
    }

    const userProfileBar = document.querySelector('.user-profile-bar');
    if (userProfileBar) {
      userProfileBar.style.cursor = 'pointer';
      userProfileBar.addEventListener('click', (e) => {
        if (e.target.closest('#btn-profile-lock') || e.target.closest('.btn-profile-lock')) {
          return;
        }
        e.preventDefault();
        openProfilePromptModal();
      });
    }

    document.getElementById('user-selector').addEventListener('change', (e) => {
      const target = e.target.value;
      e.target.blur();
      setTimeout(() => {
        switchProfileWithAuth(target);
      }, 80);
    });

    const btnRenameUser = document.getElementById('btn-rename-user');
    if (btnRenameUser) {
      btnRenameUser.addEventListener('click', () => {
        handleRenameProfile(activeUser);
      });
    }

    const btnAddUser = document.getElementById('btn-add-user');
    if (btnAddUser) {
      btnAddUser.addEventListener('click', () => {
        openProfilePromptModal();
        setTimeout(() => {
          const input = document.getElementById('modal-new-profile-input');
          if (input) {
            input.focus();
            input.select();
          }
        }, 100);
      });
    }

    const btnDeleteUser = document.getElementById('btn-delete-user');
    if (btnDeleteUser) {
      btnDeleteUser.addEventListener('click', async () => {
      if (activeUser === 'No Profile') {
        showCustomAlert({
          title: 'Cannot Delete Profile',
          subtitle: 'Protected guest state',
          iconBg: 'rgba(245, 158, 11, 0.15)',
          iconColor: 'var(--color-warning)',
          iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
          htmlContent: '<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Cannot delete the default <strong style="color:var(--text-primary);">No Profile</strong> guest state.</p>'
        });
        return;
      }
      if (getProfilePassword(activeUser)) {
        showCustomAlert({
          title: 'Profile Locked',
          subtitle: 'Password protection active',
          iconBg: 'rgba(245, 158, 11, 0.15)',
          iconColor: 'var(--color-warning)',
          iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
          htmlContent: `<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Profile <strong style="color:var(--text-primary);">&quot;${activeUser}&quot;</strong> is locked. Click the padlock icon to unlock before deleting.</p>`
        });
        return;
      }
      const userToDelete = activeUser;
      const shouldDelete = await showCustomConfirm({
        title: 'Delete Profile?',
        subtitle: 'This action cannot be undone',
        iconBg: 'rgba(239, 68, 68, 0.15)',
        iconColor: 'var(--color-error)',
        iconSvg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>',
        htmlContent: `<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Delete user profile <strong style="color:var(--text-primary);">&quot;${userToDelete}&quot;</strong> and all of its saved data?</p>`,
        confirmText: 'Delete Profile',
        cancelText: 'Cancel',
        confirmClass: 'btn-confirm-danger'
      });
      if (shouldDelete) {
        deleteProfileFromCloud(userToDelete);
        localStorage.removeItem(`tip_gc_data_${userToDelete}`);
        localStorage.removeItem(`tip_gc_sheet_${userToDelete}`);
        userProfiles = userProfiles.filter(u => u !== userToDelete);
        localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(userProfiles.filter(u => u !== 'No Profile')));
        activeUser = userProfiles.includes('JeyCub') ? 'JeyCub' : (userProfiles.find(u => u !== 'No Profile') || 'No Profile');
        localStorage.setItem(STORAGE_KEY_ACTIVE_USER, activeUser);
        updateProfileUrl();
        renderUserProfileDropdown();
        renderProfileModalList();
        loadUserData(activeUser);
        loadSheetData();
        if (activeUser === 'No Profile') {
          openProfilePromptModal();
        }
      }
      });
    }

    // Profile Lock Modal Logic & Events
    const profileLockModal = document.getElementById('profile-lock-modal');
    const lockPasswordInput = document.getElementById('lock-password-input');
    const lockModalError = document.getElementById('lock-modal-error');
    const lockModalTitle = document.getElementById('lock-modal-title');
    const lockModalSubtitle = document.getElementById('lock-modal-subtitle');
    const lockModalPrimaryBtn = document.getElementById('btn-lock-modal-primary');
    const lockModalSecondaryBtn = document.getElementById('btn-lock-modal-secondary');
    const btnProfileLock = document.getElementById('btn-profile-lock');
    const btnCloseLockModal = document.getElementById('btn-close-lock-modal');

    function standardLockPrimaryHandler() {
      // Primary action: Save the entered password (or unlock if left blank)
      const val = lockPasswordInput ? lockPasswordInput.value.trim() : '';
      if (!val) {
        // If empty, remove password (unlock)
        setProfilePassword(activeUser, '');
        renderProfileModalList();
        closeLockModal();
        return;
      }
      setProfilePassword(activeUser, val);
      renderProfileModalList();
      closeLockModal();
    }

    function standardLockSecondaryHandler() {
      // Secondary action: Explicitly remove password lock
      setProfilePassword(activeUser, '');
      renderProfileModalList();
      closeLockModal();
    }

    function standardLockKeyHandler(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        standardLockPrimaryHandler();
      } else if (e.key === 'Escape') {
        closeLockModal();
      }
    }

    function attachStandardLockModalHandlers() {
      if (lockModalPrimaryBtn) lockModalPrimaryBtn.addEventListener('click', standardLockPrimaryHandler);
      if (lockModalSecondaryBtn) lockModalSecondaryBtn.addEventListener('click', standardLockSecondaryHandler);
      if (btnCloseLockModal) btnCloseLockModal.addEventListener('click', closeLockModal);
      if (lockPasswordInput) lockPasswordInput.addEventListener('keydown', standardLockKeyHandler);
    }

    function detachStandardLockModalHandlers() {
      if (lockModalPrimaryBtn) lockModalPrimaryBtn.removeEventListener('click', standardLockPrimaryHandler);
      if (lockModalSecondaryBtn) lockModalSecondaryBtn.removeEventListener('click', standardLockSecondaryHandler);
      if (btnCloseLockModal) btnCloseLockModal.removeEventListener('click', closeLockModal);
      if (lockPasswordInput) lockPasswordInput.removeEventListener('keydown', standardLockKeyHandler);
    }

    // Attach initial standard handlers
    attachStandardLockModalHandlers();

    function openLockModal() {
      if (!profileLockModal || !activeUser || activeUser === 'No Profile') return;

      detachStandardLockModalHandlers();
      attachStandardLockModalHandlers();

      const currentPassword = getProfilePassword(activeUser);
      if (lockModalError) {
        lockModalError.style.display = 'none';
        lockModalError.textContent = '';
      }

      if (currentPassword) {
        // Mode: Already locked. Allow changing password or removing lock.
        if (lockModalTitle) lockModalTitle.textContent = `Password Lock (${activeUser})`;
        if (lockModalSubtitle) lockModalSubtitle.textContent = `Change password or remove lock.`;
        if (lockPasswordInput) {
          lockPasswordInput.value = currentPassword;
          lockPasswordInput.placeholder = "Enter new password";
        }
        if (lockModalPrimaryBtn) {
          lockModalPrimaryBtn.textContent = "Save Password";
          lockModalPrimaryBtn.style.background = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
        }
        if (lockModalSecondaryBtn) {
          lockModalSecondaryBtn.style.display = 'inline-flex';
          lockModalSecondaryBtn.textContent = "Remove Lock";
          lockModalSecondaryBtn.style.color = "var(--color-error)";
          lockModalSecondaryBtn.style.borderColor = "rgba(239, 68, 68, 0.4)";
        }
      } else {
        // Mode: Not locked. Allow setting password.
        if (lockModalTitle) lockModalTitle.textContent = `Lock Profile (${activeUser})`;
        if (lockModalSubtitle) lockModalSubtitle.textContent = `Set a password to protect this profile.`;
        if (lockPasswordInput) {
          lockPasswordInput.value = '';
          lockPasswordInput.placeholder = "Enter password to lock (e.g. 1234)";
        }
        if (lockModalPrimaryBtn) {
          lockModalPrimaryBtn.textContent = "Save & Lock";
          lockModalPrimaryBtn.style.background = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
        }
        if (lockModalSecondaryBtn) {
          lockModalSecondaryBtn.style.display = 'none';
        }
      }

      profileLockModal.style.display = 'flex';
      setTimeout(() => {
        profileLockModal.classList.add('open');
        if (lockPasswordInput) {
          lockPasswordInput.focus();
          lockPasswordInput.select();
        }
      }, 10);
    }

    function closeLockModal() {
      if (!profileLockModal) return;
      profileLockModal.classList.remove('open');
      setTimeout(() => {
        profileLockModal.style.display = 'none';
      }, 250);
    }

    if (btnProfileLock) {
      btnProfileLock.addEventListener('click', openLockModal);
    }

    if (profileLockModal) {
      profileLockModal.addEventListener('click', (e) => {
        if (e.target === profileLockModal) {
          closeLockModal();
        }
      });
    }

    // Profile Prompt Modal Event Listeners
    const btnCloseProfileModal = document.getElementById('btn-close-profile-modal');
    if (btnCloseProfileModal) {
      btnCloseProfileModal.addEventListener('click', closeProfilePromptModal);
    }

    const btnProfileModalGuest = document.getElementById('btn-profile-modal-guest');
    if (btnProfileModalGuest) {
      btnProfileModalGuest.addEventListener('click', closeProfilePromptModal);
    }

    const profilePromptModal = document.getElementById('profile-prompt-modal');
    if (profilePromptModal) {
      profilePromptModal.addEventListener('click', (e) => {
        if (e.target === profilePromptModal) {
          closeProfilePromptModal();
        }
      });
    }

    const btnModalAddProfile = document.getElementById('btn-modal-add-profile');
    const modalNewProfileInput = document.getElementById('modal-new-profile-input');
    function handleModalAddProfile() {
      if (!modalNewProfileInput) return;
      const name = modalNewProfileInput.value.trim();
      if (name) {
        modalNewProfileInput.value = '';
        selectProfileFromModal(name);
      }
    }
    if (btnModalAddProfile) {
      btnModalAddProfile.addEventListener('click', handleModalAddProfile);
    }
    if (modalNewProfileInput) {
      modalNewProfileInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleModalAddProfile();
        }
      });
    }

    
    // ==========================================================================
    // CURRICULUM & GWA SPREADSHEET ENGINE (Grades.xlsx Replica)
    // ==========================================================================
    const DEFAULT_BLANK_CURRICULUM = {
  "4th Year": {
    "sem1": [
      {
        "name": "ME Elective 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Machine Design 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "ME Project Study 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Tech Entrepreneurship",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Air Conditioning & Vent",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Vibration Engineering",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Design Project 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "ME Laws & Ethics",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Power Plant Design",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "Integration Math",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      }
    ],
    "sem2": [
      {
        "name": "Industrial Plant Eng",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "ME Project Study 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "ME Lab 3",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "ME Elective 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Integ Power & Ind Plant",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Integ Eng & Science",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Design Project 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "On-the-Job Training",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      }
    ],
    "summer": [
      {
        "name": "Manufacturing Processes",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Lab 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      }
    ]
  },
  "3rd Year": {
    "sem1": [
      {
        "name": "Deformable",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Flu Mech",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "ACDC",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Mach Elem",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Ethics",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Heat Trans",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "BOSH",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Electronics",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Comp App",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      }
    ],
    "sem2": [
      {
        "name": "Methods of Research",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Machine Design 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Refrigeration",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Combustion",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Fluid Machineries",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Eng Management",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Lab 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Materials Science",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Control Engineering",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "GEE 002",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "GEE 003",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      }
    ]
  },
  "2nd Year": {
    "sem1": [
      {
        "name": "Purp Com",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "STS",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "DM",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Statics",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "DE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "EE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Thermo",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Wrkshp",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "PE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      }
    ],
    "sem2": [
      {
        "name": "Dynamics",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "RPH",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Comp Prog",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Adv Math",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Multivar",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "EDA",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Machine",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Econ",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "PE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Thermo 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      }
    ]
  },
  "1st Year": {
    "sem1": [
      {
        "name": "Chem",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "UTS",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "MMW",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "ME",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Calc 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "Emath",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Drawing",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "PE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "NSTP",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      }
    ],
    "sem2": [
      {
        "name": "Art App",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Rizal",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "GEE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Linear",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Calc Phys",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "Calc 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "CAD",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Contemp",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "PE",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "NSTP",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      }
    ]
  }
};

    const DEFAULT_JACOB_CURRICULUM = {
  "4th Year": {
    "sem1": [
      {
        "name": "ME Elective 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Machine Design 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "ME Project Study 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Tech Entrepreneurship",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Air Conditioning & Vent",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Vibration Engineering",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Design Project 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "ME Laws & Ethics",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Power Plant Design",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "Integration Math",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      }
    ],
    "sem2": [
      {
        "name": "Industrial Plant Eng",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 4
      },
      {
        "name": "ME Project Study 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "ME Lab 3",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "ME Elective 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Integ Power & Ind Plant",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Integ Eng & Science",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Design Project 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "On-the-Job Training",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      }
    ],
    "summer": [
      {
        "name": "Manufacturing Processes",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Lab 2",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      }
    ]
  },
  "3rd Year": {
    "sem1": [
      {
        "name": "Deformable",
        "prelim": 90.08,
        "midterm": 94.89,
        "final": 94.85,
        "grade": 1.50,
        "units": 3
      },
      {
        "name": "Flu Mech",
        "prelim": 96.67,
        "midterm": 97.73,
        "final": 96.88,
        "grade": 1.25,
        "units": 3
      },
      {
        "name": "ACDC",
        "prelim": 86.94,
        "midterm": 89.91,
        "final": 92.74,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "Mach Elem",
        "prelim": 79.69,
        "midterm": 81.45,
        "final": 85.91,
        "grade": 2.25,
        "units": 3
      },
      {
        "name": "Ethics",
        "prelim": 94.59,
        "midterm": 90.93,
        "final": 95.82,
        "grade": 1.50,
        "units": 3
      },
      {
        "name": "Heat Trans",
        "prelim": 97.03,
        "midterm": 92.89,
        "final": 87.59,
        "grade": 2.00,
        "units": 2
      },
      {
        "name": "BOSH",
        "prelim": 92.65,
        "midterm": 93.93,
        "final": 91.77,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "Electronics",
        "prelim": 91.81,
        "midterm": 89.38,
        "final": 89.63,
        "grade": 2.00,
        "units": 3
      },
      {
        "name": "Comp App",
        "prelim": 91.67,
        "midterm": 96.55,
        "final": 96.95,
        "grade": 1.25,
        "units": 1
      }
    ],
    "sem2": [
      {
        "name": "Methods of Research",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Machine Design 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Refrigeration",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Combustion",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "Fluid Machineries",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Eng Management",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 2
      },
      {
        "name": "ME Lab 1",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 1
      },
      {
        "name": "Materials Science",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "Control Engineering",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "GEE 002",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      },
      {
        "name": "GEE 003",
        "prelim": "",
        "midterm": "",
        "final": "",
        "grade": "",
        "units": 3
      }
    ]
  },
  "2nd Year": {
    "sem1": [
      {
        "name": "Purp Com",
        "prelim": 90.88,
        "midterm": 92.06,
        "final": 93.36,
        "grade": 1.5,
        "units": 3
      },
      {
        "name": "STS",
        "prelim": 96.43,
        "midterm": 93.75,
        "final": 92.13,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "DM",
        "prelim": 91.19,
        "midterm": 88.43,
        "final": 84.18,
        "grade": 2.25,
        "units": 3
      },
      {
        "name": "Statics",
        "prelim": 91.63,
        "midterm": 80.58,
        "final": 90.2,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "DE",
        "prelim": 90.29,
        "midterm": 89.11,
        "final": 90.36,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "EE",
        "prelim": 78.39,
        "midterm": 78.17,
        "final": 86.28,
        "grade": 2.25,
        "units": 3
      },
      {
        "name": "Thermo",
        "prelim": 74.72,
        "midterm": 81.57,
        "final": 83.81,
        "grade": 2.5,
        "units": 3
      },
      {
        "name": "Wrkshp",
        "prelim": 92.5,
        "midterm": 87.49,
        "final": 85.83,
        "grade": 2.25,
        "units": 1
      },
      {
        "name": "PE",
        "prelim": 100,
        "midterm": 93.66,
        "final": 97.06,
        "grade": 1.25,
        "units": 2
      }
    ],
    "sem2": [
      {
        "name": "Dynamics",
        "prelim": 92.8,
        "midterm": 89.97,
        "final": 94,
        "grade": 1.5,
        "units": 2
      },
      {
        "name": "RPH",
        "prelim": 88,
        "midterm": 89.13,
        "final": 90,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "Comp Prog",
        "prelim": 99.14,
        "midterm": 96.54,
        "final": 93,
        "grade": 1.5,
        "units": 1
      },
      {
        "name": "Adv Math",
        "prelim": 97.42,
        "midterm": 95.6,
        "final": 89,
        "grade": 2,
        "units": 3
      },
      {
        "name": "Multivar",
        "prelim": 90.43,
        "midterm": 94.69,
        "final": 92,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "EDA",
        "prelim": 84.65,
        "midterm": 88.87,
        "final": 90,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "Machine",
        "prelim": 97.19,
        "midterm": 96.79,
        "final": 96,
        "grade": 1.25,
        "units": 2
      },
      {
        "name": "Econ",
        "prelim": 86.79,
        "midterm": 85.57,
        "final": 85,
        "grade": 2.25,
        "units": 3
      },
      {
        "name": "PE",
        "prelim": 98.75,
        "midterm": 99.02,
        "final": 99,
        "grade": 1,
        "units": 2
      },
      {
        "name": "Thermo 2",
        "prelim": 92.57,
        "midterm": 91.34,
        "final": 90,
        "grade": 1.75,
        "units": 3
      }
    ]
  },
  "1st Year": {
    "sem1": [
      {
        "name": "Chem",
        "prelim": 95,
        "midterm": 85,
        "final": 84,
        "grade": 1.5,
        "units": 4
      },
      {
        "name": "UTS",
        "prelim": 94,
        "midterm": 93,
        "final": 88,
        "grade": 1.5,
        "units": 3
      },
      {
        "name": "MMW",
        "prelim": 76,
        "midterm": 79,
        "final": 82,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "ME",
        "prelim": 94,
        "midterm": 90,
        "final": 85,
        "grade": 1.5,
        "units": 1
      },
      {
        "name": "Calc 1",
        "prelim": 73,
        "midterm": 80,
        "final": 70,
        "grade": 2.25,
        "units": 4
      },
      {
        "name": "Emath",
        "prelim": 44,
        "midterm": 69,
        "final": 76,
        "grade": 2,
        "units": 3
      },
      {
        "name": "Drawing",
        "prelim": 52,
        "midterm": 59,
        "final": 73,
        "grade": 2,
        "units": 1
      },
      {
        "name": "PE",
        "prelim": 97,
        "midterm": 92,
        "final": 97,
        "grade": 1,
        "units": 2
      },
      {
        "name": "NSTP",
        "prelim": 98.5,
        "midterm": 97.83,
        "final": 97,
        "grade": 1,
        "units": 3
      }
    ],
    "sem2": [
      {
        "name": "Art App",
        "prelim": "66.00",
        "midterm": 54.33,
        "final": 72,
        "grade": 2,
        "units": 3
      },
      {
        "name": "Rizal",
        "prelim": 86.88,
        "midterm": 91.92,
        "final": 94,
        "grade": 1,
        "units": 3
      },
      {
        "name": "GEE",
        "prelim": 96.88,
        "midterm": 97.63,
        "final": 94,
        "grade": 1,
        "units": 3
      },
      {
        "name": "Linear",
        "prelim": 86.22,
        "midterm": 85.47,
        "final": 89,
        "grade": 1.25,
        "units": 3
      },
      {
        "name": "Calc Phys",
        "prelim": 80.92,
        "midterm": 72.36,
        "final": 74,
        "grade": 2,
        "units": 4
      },
      {
        "name": "Calc 2",
        "prelim": 82.78,
        "midterm": 82.84,
        "final": 87,
        "grade": 1.5,
        "units": 4
      },
      {
        "name": "CAD",
        "prelim": "95.50",
        "midterm": "95.50",
        "final": 97,
        "grade": 1,
        "units": 1
      },
      {
        "name": "Contemp",
        "prelim": 80.23,
        "midterm": 77.58,
        "final": 78,
        "grade": 1.75,
        "units": 3
      },
      {
        "name": "PE",
        "prelim": "97.50",
        "midterm": 98.37,
        "final": 99,
        "grade": 1,
        "units": 2
      },
      {
        "name": "NSTP",
        "prelim": "92.00",
        "midterm": 96.67,
        "final": 99,
        "grade": 1,
        "units": 3
      }
    ]
  }
};

    let activeSheetYear = '3rd Year';
    let userSheetData = null;

    function getSheetStorageKey() {
      return `tip_gc_sheet_${activeUser}`;
    }

    function loadSheetData() {
      const savedYear = localStorage.getItem('tip_gc_active_sheet_year');

      if (activeUser === 'No Profile') {
        userSheetData = JSON.parse(JSON.stringify(DEFAULT_BLANK_CURRICULUM));
        if (savedYear && userSheetData[savedYear]) {
          activeSheetYear = savedYear;
        } else if (!userSheetData[activeSheetYear]) {
          activeSheetYear = Object.keys(userSheetData)[0] || '3rd Year';
        }
        localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
        renderSheetView();
        return;
      }

      const raw = localStorage.getItem(getSheetStorageKey());
      if (raw) {
        try {
          userSheetData = JSON.parse(raw);
          if (userSheetData['SHS']) {
            delete userSheetData['SHS'];
            saveSheetData();
          }
        } catch(e) {
          userSheetData = (activeUser === 'JeyCub' || activeUser === 'Jacob') 
            ? JSON.parse(JSON.stringify(DEFAULT_JACOB_CURRICULUM))
            : JSON.parse(JSON.stringify(DEFAULT_BLANK_CURRICULUM));
        }
      } else {
        userSheetData = (activeUser === 'JeyCub' || activeUser === 'Jacob') 
          ? JSON.parse(JSON.stringify(DEFAULT_JACOB_CURRICULUM))
          : JSON.parse(JSON.stringify(DEFAULT_BLANK_CURRICULUM));
        saveSheetData();
      }

      if (userSheetData['3rd Year']) {
        const sem2 = userSheetData['3rd Year'].sem2;
        if (!sem2 || sem2.length === 0 || (sem2.length === 1 && (!sem2[0].name || sem2[0].name.trim() === ''))) {
          userSheetData['3rd Year'].sem2 = JSON.parse(JSON.stringify(DEFAULT_JACOB_CURRICULUM['3rd Year'].sem2));
          saveSheetData();
        }
      }

      // Restore Jacob's authentic completed 3rd Year Sem 1 grades if local data is empty or missing official finals
      if ((activeUser === 'JeyCub' || activeUser === 'Jacob') && userSheetData && userSheetData['3rd Year'] && Array.isArray(userSheetData['3rd Year'].sem1)) {
        const jey3 = userSheetData['3rd Year'].sem1;
        const flu = jey3.find(s => s && s.name === 'Flu Mech');
        const acdc = jey3.find(s => s && s.name === 'ACDC');
        if (!flu || !flu.final || flu.final === '' || (acdc && (acdc.final === 1.75 || acdc.final === '1.75'))) {
          userSheetData['3rd Year'].sem1 = JSON.parse(JSON.stringify(DEFAULT_JACOB_CURRICULUM['3rd Year'].sem1));
          saveSheetData();
        }
      }

      // Restore Jacob's authentic completed 1st Year grades if local data is empty or missing
      if ((activeUser === 'JeyCub' || activeUser === 'Jacob') && userSheetData) {
        if (!userSheetData['1st Year'] || !Array.isArray(userSheetData['1st Year'].sem1) || userSheetData['1st Year'].sem1.length === 0) {
          userSheetData['1st Year'] = JSON.parse(JSON.stringify(DEFAULT_JACOB_CURRICULUM['1st Year']));
          saveSheetData();
        }
      }

      const defaultFourth = (activeUser === 'JeyCub' || activeUser === 'Jacob') 
        ? DEFAULT_JACOB_CURRICULUM['4th Year'] 
        : DEFAULT_BLANK_CURRICULUM['4th Year'];

      if (!userSheetData['4th Year']) {
        userSheetData['4th Year'] = JSON.parse(JSON.stringify(defaultFourth));
        saveSheetData();
      } else {
        ['sem1', 'sem2', 'summer'].forEach(term => {
          const list = userSheetData['4th Year'][term];
          if (!list || !Array.isArray(list) || list.length === 0 || (list.length === 1 && (!list[0].name || list[0].name.trim() === ''))) {
            userSheetData['4th Year'][term] = JSON.parse(JSON.stringify(defaultFourth[term]));
            saveSheetData();
          }
        });
      }

      if (savedYear && userSheetData[savedYear]) {
        activeSheetYear = savedYear;
      } else if (!userSheetData[activeSheetYear]) {
        activeSheetYear = Object.keys(userSheetData)[0] || '3rd Year';
      }
      localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
      renderSheetView();
    }

    function saveSheetData() {
      if (isTemporaryMode) return;
      if (!userSheetData) return;
      localStorage.setItem(getSheetStorageKey(), JSON.stringify(userSheetData));
      syncToCloud('sheet', activeUser, userSheetData);
    }

    function tipPercentToEquiv(pct, yearKey = null) {
      if (isNaN(pct) || pct <= 0) return '--';
      if (pct <= 5.00) return pct.toFixed(2);

      const yr = yearKey || activeSheetYear;
      const rPct = Math.round(pct * 100) / 100;
      if (yr === '1st Year') {
        // 1st Year (Zero-base / 50% passing scale)
        if (rPct >= 94.0) return '1.00';
        if (rPct > 88.5) return '1.25';
        if (rPct > 83.0) return '1.50';
        if (rPct > 77.5) return '1.75';
        if (rPct >= 72.0) return '2.00';
        if (rPct >= 65.5) return '2.25';
        if (rPct > 61.0) return '2.50';
        if (rPct > 55.5) return '2.75';
        if (rPct >= 50.0) return '3.00';
        return '5.00';
      } else {
        // 2nd Year, 3rd Year, 4th Year (75% passing scale)
        if (rPct >= 99.0) return '1.00';
        if (rPct >= 96.0) return '1.25';
        if (rPct >= 93.0) return '1.50';
        if (rPct >= 90.0) return '1.75';
        if (rPct >= 87.0) return '2.00';
        if (rPct >= 84.0) return '2.25';
        if (rPct >= 81.0) return '2.50';
        if (rPct >= 78.0) return '2.75';
        if (rPct >= 75.0) return '3.00';
        return '5.00';
      }
    }

    function computeRowGrade(row, yearKey = null) {
      const manual_g = parseFloat(row.grade);
      // 1. MANUAL / RECORDED GRADE: If an explicit final equivalent (1.00 - 5.00) is stored directly, use it
      if (!isNaN(manual_g) && manual_g >= 1.00 && manual_g <= 5.00) {
        return manual_g;
      }

      const f = parseFloat(row.final);
      const m = parseFloat(row.midterm);
      const p = parseFloat(row.prelim);

      // 2. FINALS: If Finals grade is encoded, compute official rating
      if (!isNaN(f)) {
        return parseFloat(tipPercentToEquiv(f, yearKey)) || f;
      }

      // 3. MIDTERMS: If Midterms grade is encoded (and no Finals), focus on Midterms and disregard Prelims
      if (!isNaN(m)) {
        return parseFloat(tipPercentToEquiv(m, yearKey)) || m;
      }

      // 4. PRELIMS: If Prelims grade is encoded (and no Midterms / Finals), use Prelims
      if (!isNaN(p)) {
        return parseFloat(tipPercentToEquiv(p, yearKey)) || p;
      }

      // 5. EMPTY: Disregard from GWA calculation
      return NaN;
    }

    function calculateTotalGwa() {
      if (!userSheetData || typeof userSheetData !== 'object') return { gwa: 0, count: 0, gwa1: 0, gwa2: 0, gwa3: 0, gwa4: 0, divisor: 4 };

      const gwa1 = calculateYearGwa('1st Year');
      const gwa2 = calculateYearGwa('2nd Year');
      const gwa3 = calculateYearGwa('3rd Year');
      const gwa4 = calculateYearGwa('4th Year');

      const yearsWithGrades = [
        { name: '1st Year', gwa: gwa1 },
        { name: '2nd Year', gwa: gwa2 },
        { name: '3rd Year', gwa: gwa3 },
        { name: '4th Year', gwa: gwa4 }
      ].filter(y => y.gwa > 0);

      if (yearsWithGrades.length === 0) return { gwa: 0, count: 0, gwa1: 0, gwa2: 0, gwa3: 0, gwa4: 0, divisor: 4 };

      // User specified formula: (4th year + 3rd + 2nd + 1st) / 4
      const sum = gwa1 + gwa2 + gwa3 + gwa4;
      const divisor = (gwa4 > 0) ? 4 : yearsWithGrades.length;
      const gwa = sum / divisor;

      return {
        gwa,
        gwa1,
        gwa2,
        gwa3,
        gwa4,
        divisor,
        count: yearsWithGrades.length
      };
    }

    // Official T.I.P. Registrar Standard: Truncate GWA to 2 decimal places (do not round up, e.g. 1.718 -> 1.71)
    function formatGwa(val) {
      if (isNaN(val) || val <= 0) return '--';
      const truncated = Math.floor(val * 100 + 0.0000001) / 100;
      return truncated.toFixed(2);
    }

    function updateTotalGwaDisplay() {
      const el = document.getElementById('total-gwa-display');
      if (!el) return;
      if (!isTemporaryMode) {
        el.style.display = 'none';
        return;
      }
      el.style.display = 'inline-flex';
      const res = calculateTotalGwa();
      const valEl = el.querySelector('.total-gwa-val');
      if (valEl) {
        valEl.textContent = res.gwa > 0 ? formatGwa(res.gwa) : '--';
      }
      if (res.gwa > 0) {
        const parts = [];
        if (res.gwa4 > 0) parts.push(`4th: ${formatGwa(res.gwa4)}`);
        if (res.gwa3 > 0) parts.push(`3rd: ${formatGwa(res.gwa3)}`);
        if (res.gwa2 > 0) parts.push(`2nd: ${formatGwa(res.gwa2)}`);
        if (res.gwa1 > 0) parts.push(`1st: ${formatGwa(res.gwa1)}`);
        el.title = `Total GWA = (${parts.join(' + ')}) / ${res.divisor} = ${formatGwa(res.gwa)}`;
      } else {
        el.title = `Total Cumulative GWA: No graded subjects yet`;
      }
    }
    function calculateYearGwa(yearKey) {
      if (!userSheetData || !userSheetData[yearKey]) return 0;
      const data = userSheetData[yearKey];

      function getSemGwa(semRows) {
        if (!semRows) return 0;
        let gradedUnits = 0;
        let weightedSum = 0;
        let validCount = 0;
        semRows.forEach(r => {
          const isNstp = r.name && r.name.trim().toUpperCase() === 'NSTP';
          const g = computeRowGrade(r, yearKey);
          const u = parseFloat(r.units) || (yearKey === 'SHS' ? 1 : 0);
          if (!isNaN(g) && (yearKey === 'SHS' || u > 0)) {
            if (!isNstp) {
              weightedSum += g * (yearKey === 'SHS' ? 1 : u);
              gradedUnits += u;
              validCount++;
            }
          }
        });
        if (yearKey === 'SHS') {
          return validCount > 0 ? (weightedSum / validCount) : 0;
        }
        return gradedUnits > 0 && validCount > 0 ? (weightedSum / gradedUnits) : 0;
      }

      const gwa1 = getSemGwa(data.sem1);
      const gwa2 = getSemGwa(data.sem2);
      const gwaSummer = (yearKey === '4th Year' && data.summer) ? getSemGwa(data.summer) : 0;

      const validGwas = [];
      if (gwa1 > 0) validGwas.push(Math.floor(gwa1 * 100 + 0.0000001) / 100);
      if (gwa2 > 0) validGwas.push(Math.floor(gwa2 * 100 + 0.0000001) / 100);
      if (gwaSummer > 0) validGwas.push(Math.floor(gwaSummer * 100 + 0.0000001) / 100);

      if (validGwas.length > 0) {
        return validGwas.reduce((acc, val) => acc + val, 0) / validGwas.length;
      }
      return 0;
    }

    function renderSheetYearTabs(currentAnnualGwa = 0) {
      if (!userSheetData) return;

      const yearOrder = ['4th Year', '3rd Year', '2nd Year', '1st Year'];
      const sortedKeys = Object.keys(userSheetData).sort((a, b) => {
        const idxA = yearOrder.indexOf(a);
        const idxB = yearOrder.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
      });

      const activeGwa = currentAnnualGwa || calculateYearGwa(activeSheetYear);

      // 1. Update Year Dropdown Summary Button
      const yearLabelEl = document.getElementById('year-dropdown-label');
      if (yearLabelEl) {
        yearLabelEl.textContent = activeSheetYear || 'Select Year';
      }
      const yearGwaEl = document.getElementById('year-dropdown-gwa');
      if (yearGwaEl) {
        if (activeGwa > 0) {
          yearGwaEl.innerHTML = `• GWA: <strong>${formatGwa(activeGwa)}</strong>`;
          yearGwaEl.style.display = 'inline';
        } else {
          yearGwaEl.innerHTML = '';
          yearGwaEl.style.display = 'none';
        }
      }

      // 2. Populate Year Dropdown Menu (excluding currently selected year)
      const menu = document.getElementById('year-dropdown-menu');
      if (menu) {
        menu.innerHTML = '';
        sortedKeys.forEach(yearKey => {
          if (yearKey === activeSheetYear) return;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'year-dropdown-item';
          btn.dataset.year = yearKey;

          const yGwa = calculateYearGwa(yearKey);
          btn.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.35rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              <span class="year-item-name">${yearKey}</span>
              ${yGwa > 0 ? `<span class="year-item-gwa" style="color: var(--accent-primary); font-size: 0.68rem; font-weight: 700;">• GWA: ${formatGwa(yGwa)}</span>` : ''}
            </div>
          `;
          btn.title = `Switch to ${yearKey} (Ctrl + ← / →)`;
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            activeSheetYear = yearKey;
            if (activeSheetYear !== '4th Year' && activeSemester === 'summer') {
              activeSemester = 'sem1';
              localStorage.setItem('tip_gc_active_sheet_sem', 'sem1');
            }
            localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
            const yearDropdown = document.getElementById('year-dropdown');
            if (yearDropdown) yearDropdown.removeAttribute('open');
            renderSheetView();
          });
          menu.appendChild(btn);
        });
        initYearDropdownDragAndHold();
        initSemDropdownDragAndHold();
      }

      // Fallback for legacy year-tabs-container if present
      const container = document.getElementById('year-tabs-container');
      if (container) {
        container.innerHTML = '';
        sortedKeys.forEach(yearKey => {
          const btn = document.createElement('button');
          const isActive = yearKey === activeSheetYear;
          btn.className = `year-tab-btn ${isActive ? 'active' : ''}`;
          const yGwa = isActive ? activeGwa : calculateYearGwa(yearKey);
          if (yGwa > 0) {
            btn.innerHTML = `<span>${yearKey}</span><span class="year-tab-gwa" style="font-weight: ${isActive ? '600' : '500'}; opacity: ${isActive ? '0.95' : '0.8'}; font-size: 0.775rem;"> • <span class="gwa-label-text">GWA: </span><strong>${formatGwa(yGwa)}</strong></span>`;
          } else {
            btn.innerHTML = `<span>${yearKey}</span>${isActive ? '<span class="year-tab-gwa" style="font-weight: 500; opacity: 0.65; font-size: 0.775rem;"> • <span class="gwa-label-text">GWA: </span>--</span>' : ''}`;
          }
          btn.title = `Switch Year Level (Ctrl + ← / →)`;
          btn.addEventListener('click', () => {
            activeSheetYear = yearKey;
            localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
            renderSheetView();
          });
          container.appendChild(btn);
        });
      }
    }

    // Hidden Sheet Columns State (Scoped per Year and Semester, e.g. "3rd Year_sem1": ["prelim"])
    let hiddenSheetColsMap = {};
    try {
      hiddenSheetColsMap = JSON.parse(localStorage.getItem('tip_gc_hidden_cols_map')) || {};
    } catch(err) {
      hiddenSheetColsMap = {};
    }

    function getHiddenColsFor(yearKey, semKey) {
      const key = `${yearKey}_${semKey}`;
      return hiddenSheetColsMap[key] || [];
    }

    function updateHiddenColumnView() {
      if (!activeSheetYear) return;

      const colOrder = ['prelim', 'midterm', 'final'];

      const activeSemKeys = activeSheetYear === '4th Year' ? ['sem1', 'sem2', 'summer'] : ['sem1', 'sem2'];

      activeSemKeys.forEach(semKey => {
        const card = document.getElementById(`${semKey}-card`);
        const hiddenCols = getHiddenColsFor(activeSheetYear, semKey);

        if (card) {
          ['prelim', 'midterm', 'final'].forEach(col => {
            const cls = `col-hidden-${col}`;
            if (hiddenCols.includes(col)) {
              card.classList.add(cls);
            } else {
              card.classList.remove(cls);
            }
          });
        }

        // Update Unhide Pills for this specific semester
        const unhideBar = document.getElementById(`${semKey}-unhide-bar`);
        if (unhideBar) {
          unhideBar.innerHTML = '';
          const sortedHiddenCols = [...hiddenCols].sort((a, b) => colOrder.indexOf(a) - colOrder.indexOf(b));
          if (sortedHiddenCols.length > 0) {
            sortedHiddenCols.forEach(col => {
              const pill = document.createElement('button');
              pill.className = 'unhide-pill';
              const label = col.charAt(0).toUpperCase() + col.slice(1) + 's';
              pill.innerHTML = `+ Show ${label}`;
              const semLabel = semKey === 'sem1' ? '1st Sem' : (semKey === 'sem2' ? '2nd Sem' : 'Summer');
              pill.title = `Click to restore ${label} column for ${activeSheetYear} ${semLabel}`;
              pill.addEventListener('click', () => {
                toggleHideColumn(col, semKey);
              });
              unhideBar.appendChild(pill);
            });
          }
        }
      });
    }

    function toggleHideColumn(col, semKey) {
      if (!activeSheetYear || !semKey) return;
      const key = `${activeSheetYear}_${semKey}`;
      if (!hiddenSheetColsMap[key]) {
        hiddenSheetColsMap[key] = [];
      }
      const list = hiddenSheetColsMap[key];
      const idx = list.indexOf(col);
      if (idx > -1) {
        list.splice(idx, 1);
      } else {
        list.push(col);
      }
      localStorage.setItem('tip_gc_hidden_cols_map', JSON.stringify(hiddenSheetColsMap));
      updateHiddenColumnView();
    }

    function renderSemesterTable(semKey, tbodyId, summaryId, badgeUnitsId, badgeGwaId) {
      const tbody = document.getElementById(tbodyId);
      if (!tbody || !userSheetData || !userSheetData[activeSheetYear]) return { gwa: 0, units: 0 };

      tbody.innerHTML = '';
      const rows = userSheetData[activeSheetYear][semKey] || [];
      const rowCount = Math.max(rows.length, 1);
      tbody.style.setProperty('--sheet-row-count', rowCount);
      const table = tbody.closest('table');
      if (table) {
        table.style.setProperty('--sheet-row-count', rowCount);
      }

      let totalUnits = 0;
      let gradedUnits = 0;
      let weightedSum = 0;
      let validGradesCount = 0;

      rows.forEach((r, idx) => {
        const tr = document.createElement('tr');
        const computedGrade = computeRowGrade(r, activeSheetYear);
        const units = parseFloat(r.units) || 0;
        const isNstp = r.name && r.name.trim().toUpperCase() === 'NSTP';
        if (!isNstp) {
          totalUnits += units;
        }

        let gradeBadge = '<span class="sheet-grade-cell">--</span>';
        if (!isNaN(computedGrade)) {
          const isPass = computedGrade <= 3.00;
          const displayText = computedGrade.toFixed(2);
          gradeBadge = `<span class="sheet-grade-cell ${isPass ? 'pass' : 'fail'}">${displayText}</span>`;
          if (units > 0 && !isNstp) {
            weightedSum += computedGrade * units;
            gradedUnits += units;
            validGradesCount++;
          }
        }

        const deleteBtnHtml = '';
        const subjName = r.name || '';
        const nameLen = subjName.length;
        const lenAttr = nameLen > 22 ? 'xlong' : (nameLen > 15 ? 'long' : (nameLen > 10 ? 'med' : 'normal'));

        tr.innerHTML = `
          <td class="col-subj"><input type="text" class="subj-input" value="${subjName}" placeholder="Subject Name" data-field="name" data-sem="${semKey}" data-idx="${idx}" data-len="${lenAttr}" title="${subjName}"></td>
          <td class="col-prelim" style="text-align: center;"><input type="number" min="0" max="100" step="0.01" inputmode="decimal" class="num-input" value="${r.prelim !== undefined ? r.prelim : ''}" placeholder="--" data-field="prelim" data-sem="${semKey}" data-idx="${idx}"></td>
          <td class="col-midterm" style="text-align: center;"><input type="number" min="0" max="100" step="0.01" inputmode="decimal" class="num-input" value="${r.midterm !== undefined ? r.midterm : ''}" placeholder="--" data-field="midterm" data-sem="${semKey}" data-idx="${idx}"></td>
          <td class="col-final" style="text-align: center;"><input type="number" min="0" max="100" step="0.01" inputmode="decimal" class="num-input" value="${r.final !== undefined ? r.final : ''}" placeholder="--" data-field="final" data-sem="${semKey}" data-idx="${idx}"></td>
          <td class="col-grade" style="text-align: center;">${gradeBadge}</td>
          <td class="col-units" style="text-align: center;"><input type="text" class="num-input units-input" value="${r.units !== undefined && r.units !== '' ? r.units : ''}" placeholder="" data-field="units" data-sem="${semKey}" data-idx="${idx}"></td>
          <td style="text-align: center;">
            ${deleteBtnHtml}
          </td>
        `;
        tbody.appendChild(tr);
      });

      const semGwa = gradedUnits > 0 && validGradesCount > 0 ? (weightedSum / gradedUnits) : 0;

      // Update summary
      const summaryEl = document.getElementById(summaryId);
      if (summaryEl) {
        summaryEl.innerHTML = `<span class="sem-footer-units">Units: <strong style="color: var(--text-primary);">${totalUnits}</strong></span><span class="sem-footer-gwa">GWA: <strong style="color: var(--accent-primary);">${formatGwa(semGwa)}</strong></span>`;
      }

      return { gwa: semGwa, units: totalUnits };
    }

    function renderSheetView() {
      if (!userSheetData) return;

      if (activeSheetYear === '4th Year' && userSheetData['4th Year']) {
        const defaultFourth = (activeUser === 'JeyCub' || activeUser === 'Jacob') 
          ? DEFAULT_JACOB_CURRICULUM['4th Year'] 
          : DEFAULT_BLANK_CURRICULUM['4th Year'];
        ['sem1', 'sem2', 'summer'].forEach(term => {
          const list = userSheetData['4th Year'][term];
          if (!list || !Array.isArray(list) || list.length === 0 || (list.length === 1 && (!list[0].name || list[0].name.trim() === ''))) {
            userSheetData['4th Year'][term] = JSON.parse(JSON.stringify(defaultFourth[term]));
          }
        });
      }

      // If activeSheetYear is not 4th Year and activeSemester is summer, reset to sem1
      if (activeSheetYear !== '4th Year' && activeSemester === 'summer') {
        activeSemester = 'sem1';
        localStorage.setItem('tip_gc_active_sheet_sem', 'sem1');
      }

      const sem1Stats = renderSemesterTable('sem1', 'sem1-tbody', 'sem1-footer-summary');
      const sem2Stats = renderSemesterTable('sem2', 'sem2-tbody', 'sem2-footer-summary');
      const summerStats = activeSheetYear === '4th Year' ? renderSemesterTable('summer', 'summer-tbody', 'summer-footer-summary') : { gwa: 0, units: 0 };

      updateHiddenColumnView();

      let annualGwa = 0;
      const validGwas = [];
      if (sem1Stats.gwa > 0) validGwas.push(Math.floor(sem1Stats.gwa * 100 + 0.0000001) / 100);
      if (sem2Stats.gwa > 0) validGwas.push(Math.floor(sem2Stats.gwa * 100 + 0.0000001) / 100);
      if (activeSheetYear === '4th Year' && summerStats.gwa > 0) validGwas.push(Math.floor(summerStats.gwa * 100 + 0.0000001) / 100);

      if (validGwas.length > 0) {
        annualGwa = validGwas.reduce((a, b) => a + b, 0) / validGwas.length;
      }

      // Update Single-Semester View Visibility
      const btnSem1 = document.getElementById('btn-switch-sem1');
      const btnSem2 = document.getElementById('btn-switch-sem2');
      const btnSummer = document.getElementById('btn-switch-summer');
      const cardSem1 = document.getElementById('sem1-card');
      const cardSem2 = document.getElementById('sem2-card');
      const cardSummer = document.getElementById('summer-card');

      if (btnSummer) {
        btnSummer.style.display = activeSheetYear === '4th Year' ? 'flex' : 'none';
      }

      if (btnSem1 && btnSem2 && cardSem1 && cardSem2) {
        btnSem1.classList.toggle('active', activeSemester === 'sem1');
        btnSem2.classList.toggle('active', activeSemester === 'sem2');
        if (btnSummer) {
          btnSummer.classList.toggle('active', activeSemester === 'summer');
        }

        cardSem1.style.display = activeSemester === 'sem1' ? 'flex' : 'none';
        cardSem2.style.display = activeSemester === 'sem2' ? 'flex' : 'none';
        if (cardSummer) {
          cardSummer.style.display = (activeSheetYear === '4th Year' && activeSemester === 'summer') ? 'flex' : 'none';
        }
      }

      // Update semester dropdown label and title
      const semDropdownLabel = document.getElementById('sem-dropdown-label');
      const semSummary = document.getElementById('sem-dropdown-summary');
      const semDropdown = document.getElementById('sem-dropdown');
      if (semDropdownLabel) {
        if (activeSheetYear === '4th Year' && activeSemester === 'summer') {
          semDropdownLabel.textContent = 'Summer';
        } else if (activeSemester === 'sem2') {
          semDropdownLabel.textContent = 'Second Semester';
        } else {
          semDropdownLabel.textContent = 'First Semester';
        }
      }
      if (semSummary) {
        semSummary.title = activeSheetYear === '4th Year'
          ? 'Select Semester (Hold & drag or click)'
          : 'Click to toggle semester (Shift + ← / →)';
      }
      if (semDropdown && activeSheetYear !== '4th Year') {
        semDropdown.removeAttribute('open');
      }

      // Hide Add Subject buttons on 1st, 2nd, and 3rd year
      const btnAddSem1 = document.getElementById('btn-add-sem1-row');
      const btnAddSem2 = document.getElementById('btn-add-sem2-row');
      const btnAddSummer = document.getElementById('btn-add-summer-row');

      if (btnAddSem1) {
        if (activeSheetYear === '1st Year' || activeSheetYear === '2nd Year' || activeSheetYear === '3rd Year') {
          btnAddSem1.style.display = 'none';
        } else {
          btnAddSem1.style.display = 'inline-flex';
        }
      }

      if (btnAddSem2) {
        if (activeSheetYear === '1st Year' || activeSheetYear === '2nd Year' || activeSheetYear === '3rd Year') {
          btnAddSem2.style.display = 'none';
        } else {
          btnAddSem2.style.display = 'inline-flex';
        }
      }

      if (btnAddSummer) {
        btnAddSummer.style.display = activeSheetYear === '4th Year' ? 'inline-flex' : 'none';
      }

      localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
      localStorage.setItem('tip_gc_active_sheet_sem', activeSemester);

      renderSheetYearTabs(annualGwa);
      updateTotalGwaDisplay();
    }

    // Semester Switcher Event Listeners
    let activeSemester = localStorage.getItem('tip_gc_active_sheet_sem') || 'sem1';
    if (activeSemester !== 'sem1' && activeSemester !== 'sem2' && activeSemester !== 'summer') activeSemester = 'sem1';

    function setSheetSemester(sem) {
      if (sem !== 'sem1' && sem !== 'sem2' && (sem !== 'summer' || activeSheetYear !== '4th Year')) return;
      activeSemester = sem;
      localStorage.setItem('tip_gc_active_sheet_sem', sem);
      const semDropdown = document.getElementById('sem-dropdown');
      if (semDropdown) semDropdown.removeAttribute('open');
      renderSheetView();
    }

    const btnSwitchSem1 = document.getElementById('btn-switch-sem1');
    const btnSwitchSem2 = document.getElementById('btn-switch-sem2');
    const btnSwitchSummer = document.getElementById('btn-switch-summer');

    if (btnSwitchSem1) {
      btnSwitchSem1.addEventListener('click', (e) => {
        e.preventDefault();
        setSheetSemester('sem1');
      });
    }
    if (btnSwitchSem2) {
      btnSwitchSem2.addEventListener('click', (e) => {
        e.preventDefault();
        setSheetSemester('sem2');
      });
    }
    if (btnSwitchSummer) {
      btnSwitchSummer.addEventListener('click', (e) => {
        e.preventDefault();
        setSheetSemester('summer');
      });
    }

    // Semester summary click toggle (for 1st, 2nd, and 3rd year)
    const semSummary = document.getElementById('sem-dropdown-summary');
    if (semSummary) {
      semSummary.addEventListener('click', (e) => {
        if (activeSheetYear !== '4th Year') {
          e.preventDefault();
          e.stopPropagation();
          const nextSem = activeSemester === 'sem1' ? 'sem2' : 'sem1';
          setSheetSemester(nextSem);
        }
      });
    }

    // Close semester and year dropdowns on outside click
    document.addEventListener('click', (e) => {
      const semDropdown = document.getElementById('sem-dropdown');
      if (semDropdown && semDropdown.hasAttribute('open') && !semDropdown.contains(e.target)) {
        semDropdown.removeAttribute('open');
      }
      const yearDropdown = document.getElementById('year-dropdown');
      if (yearDropdown && yearDropdown.hasAttribute('open') && !yearDropdown.contains(e.target)) {
        yearDropdown.removeAttribute('open');
      }
    });

    // Touch Drag-and-Hold Selection for Year Level Dropdown
    function initYearDropdownDragAndHold() {
      const dropdown = document.getElementById('year-dropdown');
      const summary = document.getElementById('year-dropdown-summary');
      if (!dropdown || !summary || dropdown.dataset.dragHoldInitialized) return;
      dropdown.dataset.dragHoldInitialized = 'true';

      let isDragging = false;
      let hasMoved = false;
      let startX = 0;
      let startY = 0;
      let lastHoveredItem = null;
      let openedByTouch = false;

      const clearHover = () => {
        if (lastHoveredItem) {
          lastHoveredItem.classList.remove('drag-hover');
          lastHoveredItem = null;
        }
      };

      const getDropdownItemFromPoint = (x, y) => {
        const el = document.elementFromPoint(x, y);
        if (el) {
          const item = el.closest('.year-dropdown-item');
          if (item) return item;
        }
        // Proximity buffer: check if touch is within vertical row boundaries of items
        const menu = document.getElementById('year-dropdown-menu');
        if (menu && dropdown.hasAttribute('open')) {
          const mRect = menu.getBoundingClientRect();
          if (x >= mRect.left - 45 && x <= mRect.right + 45 && y >= mRect.top && y <= mRect.bottom) {
            const items = menu.querySelectorAll('.year-dropdown-item');
            for (const it of items) {
              const r = it.getBoundingClientRect();
              if (y >= r.top && y <= r.bottom) {
                return it;
              }
            }
          }
        }
        return null;
      };

      dropdown.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        isDragging = true;
        hasMoved = false;
        clearHover();

        const wasOpen = dropdown.hasAttribute('open');
        openedByTouch = false;

        // If touch starts on the summary and dropdown is closed, immediately open it
        // so options are in the layout and immediately draggable
        if (!wasOpen && summary.contains(e.target)) {
          dropdown.setAttribute('open', '');
          openedByTouch = true;
        }

        const item = getDropdownItemFromPoint(touch.clientX, touch.clientY);
        if (item) {
          lastHoveredItem = item;
          item.classList.add('drag-hover');
        }
      }, { passive: true });

      window.addEventListener('touchmove', (e) => {
        if (!isDragging || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;

        if (!hasMoved) {
          if (Math.hypot(dx, dy) > 7) {
            hasMoved = true;
          }
        }

        if (hasMoved) {
          if (e.cancelable) {
            e.preventDefault();
          }

          const item = getDropdownItemFromPoint(touch.clientX, touch.clientY);
          if (item !== lastHoveredItem) {
            clearHover();
            if (item && dropdown.contains(item)) {
              lastHoveredItem = item;
              item.classList.add('drag-hover');
              if (navigator.vibrate) {
                try { navigator.vibrate(10); } catch (_) {}
              }
            }
          }
        }
      }, { passive: false });

      const finishTouch = (e) => {
        if (!isDragging) return;
        isDragging = false;

        if (hasMoved) {
          if (e.cancelable) e.preventDefault();
          if (lastHoveredItem) {
            const itemToClick = lastHoveredItem;
            clearHover();
            itemToClick.click();
            dropdown.removeAttribute('open');
          } else {
            clearHover();
            dropdown.removeAttribute('open');
          }
        } else {
          clearHover();
          if (openedByTouch) {
            // Dropdown opened on touchstart. Prevent subsequent click on summary from closing it immediately
            const preventToggle = (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              summary.removeEventListener('click', preventToggle, true);
            };
            summary.addEventListener('click', preventToggle, { capture: true, once: true });
          }
        }
      };

      window.addEventListener('touchend', finishTouch, { passive: false });
      window.addEventListener('touchcancel', () => {
        isDragging = false;
        hasMoved = false;
        clearHover();
      }, { passive: true });
    }

    initYearDropdownDragAndHold();

    // Touch Drag-and-Hold Selection for Semester Dropdown (4th Year)
    function initSemDropdownDragAndHold() {
      const dropdown = document.getElementById('sem-dropdown');
      const summary = document.getElementById('sem-dropdown-summary');
      if (!dropdown || !summary || dropdown.dataset.dragHoldInitialized) return;
      dropdown.dataset.dragHoldInitialized = 'true';

      let isDragging = false;
      let hasMoved = false;
      let startX = 0;
      let startY = 0;
      let lastHoveredItem = null;
      let openedByTouch = false;

      const clearHover = () => {
        if (lastHoveredItem) {
          lastHoveredItem.classList.remove('drag-hover');
          lastHoveredItem = null;
        }
      };

      const getSemItemFromPoint = (x, y) => {
        const el = document.elementFromPoint(x, y);
        if (el) {
          const item = el.closest('.sem-dropdown-item');
          if (item && item.style.display !== 'none') return item;
        }
        // Proximity buffer: check if touch is within vertical row boundaries of items
        const menu = document.getElementById('sem-dropdown-menu');
        if (menu && dropdown.hasAttribute('open')) {
          const mRect = menu.getBoundingClientRect();
          if (x >= mRect.left - 45 && x <= mRect.right + 45 && y >= mRect.top && y <= mRect.bottom) {
            const items = menu.querySelectorAll('.sem-dropdown-item');
            for (const it of items) {
              if (it.style.display === 'none') continue;
              const r = it.getBoundingClientRect();
              if (y >= r.top && y <= r.bottom) {
                return it;
              }
            }
          }
        }
        return null;
      };

      dropdown.addEventListener('touchstart', (e) => {
        if (activeSheetYear !== '4th Year') return; // Only drag-and-hold on 4th Year
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        isDragging = true;
        hasMoved = false;
        clearHover();

        const wasOpen = dropdown.hasAttribute('open');
        openedByTouch = false;

        // If touch starts on the summary and dropdown is closed, immediately open it
        if (!wasOpen && summary.contains(e.target)) {
          dropdown.setAttribute('open', '');
          openedByTouch = true;
        }

        const item = getSemItemFromPoint(touch.clientX, touch.clientY);
        if (item) {
          lastHoveredItem = item;
          item.classList.add('drag-hover');
        }
      }, { passive: true });

      window.addEventListener('touchmove', (e) => {
        if (!isDragging || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;

        if (!hasMoved) {
          if (Math.hypot(dx, dy) > 7) {
            hasMoved = true;
          }
        }

        if (hasMoved) {
          if (e.cancelable) {
            e.preventDefault();
          }

          const item = getSemItemFromPoint(touch.clientX, touch.clientY);
          if (item !== lastHoveredItem) {
            clearHover();
            if (item && dropdown.contains(item)) {
              lastHoveredItem = item;
              item.classList.add('drag-hover');
              if (navigator.vibrate) {
                try { navigator.vibrate(10); } catch (_) {}
              }
            }
          }
        }
      }, { passive: false });

      const finishTouch = (e) => {
        if (!isDragging) return;
        isDragging = false;

        if (hasMoved) {
          if (e.cancelable) e.preventDefault();
          if (lastHoveredItem) {
            const itemToClick = lastHoveredItem;
            clearHover();
            itemToClick.click();
            dropdown.removeAttribute('open');
          } else {
            clearHover();
            dropdown.removeAttribute('open');
          }
        } else {
          clearHover();
          if (openedByTouch) {
            // Dropdown opened on touchstart. Prevent subsequent click on summary from closing it immediately
            const preventToggle = (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              summary.removeEventListener('click', preventToggle, true);
            };
            summary.addEventListener('click', preventToggle, { capture: true, once: true });
          }
        }
      };

      window.addEventListener('touchend', finishTouch, { passive: false });
      window.addEventListener('touchcancel', () => {
        isDragging = false;
        hasMoved = false;
        clearHover();
      }, { passive: true });
    }

    initSemDropdownDragAndHold();

    function updateSheetCalculationsOnly() {
      if (!userSheetData || !userSheetData[activeSheetYear]) return;

      let annualGwaCalc = { sem1Gwa: 0, sem2Gwa: 0, summerGwa: 0 };
      const semKeys = activeSheetYear === '4th Year' ? ['sem1', 'sem2', 'summer'] : ['sem1', 'sem2'];

      semKeys.forEach(semKey => {
        const tbody = document.getElementById(`${semKey}-tbody`);
        if (!tbody) return;

        const rows = userSheetData[activeSheetYear][semKey] || [];
        const trs = tbody.querySelectorAll('tr');

        let totalUnits = 0;
        let gradedUnits = 0;
        let weightedSum = 0;
        let validGradesCount = 0;

        rows.forEach((r, idx) => {
          const computedGrade = computeRowGrade(r);
          const units = parseFloat(r.units) || 0;
          totalUnits += units;

          const tr = trs[idx];
          if (tr) {
            const gradeBadgeCell = tr.querySelector('.sheet-grade-cell');
            if (gradeBadgeCell) {
              if (!isNaN(computedGrade)) {
                const isPass = computedGrade <= 3.00;
                const displayText = computedGrade.toFixed(2);
                gradeBadgeCell.className = `sheet-grade-cell ${isPass ? 'pass' : 'fail'}`;
                gradeBadgeCell.textContent = displayText;
              } else {
                gradeBadgeCell.className = 'sheet-grade-cell';
                gradeBadgeCell.textContent = '--';
              }
            }
          }

          if (!isNaN(computedGrade) && units > 0) {
            weightedSum += computedGrade * units;
            gradedUnits += units;
            validGradesCount++;
          }
        });

        const semGwa = gradedUnits > 0 && validGradesCount > 0 ? (weightedSum / gradedUnits) : 0;
        if (semKey === 'sem1') annualGwaCalc.sem1Gwa = semGwa;
        if (semKey === 'sem2') annualGwaCalc.sem2Gwa = semGwa;
        if (semKey === 'summer') annualGwaCalc.summerGwa = semGwa;

        const sSummary = document.getElementById(`${semKey}-footer-summary`);
        if (sSummary) {
          sSummary.innerHTML = `<span class="sem-footer-units">Units: <strong style="color: var(--text-primary);">${totalUnits}</strong></span><span class="sem-footer-gwa">GWA: <strong style="color: var(--accent-primary);">${formatGwa(semGwa)}</strong></span>`;
        }
      });

      let annualGwa = 0;
      const validGwas = [];
      if (annualGwaCalc.sem1Gwa > 0) validGwas.push(Math.floor(annualGwaCalc.sem1Gwa * 100 + 0.0000001) / 100);
      if (annualGwaCalc.sem2Gwa > 0) validGwas.push(Math.floor(annualGwaCalc.sem2Gwa * 100 + 0.0000001) / 100);
      if (activeSheetYear === '4th Year' && annualGwaCalc.summerGwa > 0) validGwas.push(Math.floor(annualGwaCalc.summerGwa * 100 + 0.0000001) / 100);

      if (validGwas.length > 0) {
        annualGwa = validGwas.reduce((a, b) => a + b, 0) / validGwas.length;
      }
      renderSheetYearTabs(annualGwa);
      updateTotalGwaDisplay();
    }

    // Hidden Shortcut: Typing '+' in Units adds a subject, typing '-' removes a subject
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      if (target && target.dataset && target.dataset.field === 'units' && target.dataset.sem) {
        const semKey = target.dataset.sem;
        const idx = parseInt(target.dataset.idx, 10);

        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          if (userSheetData && userSheetData[activeSheetYear] && userSheetData[activeSheetYear][semKey]) {
            userSheetData[activeSheetYear][semKey].splice(idx + 1, 0, {
              name: '', prelim: '', midterm: '', final: '', grade: '', units: ''
            });
            saveSheetData();
            renderSheetView();
            // Focus the new subject name input
            setTimeout(() => {
              const newSubjInput = document.querySelector(`input[data-field="name"][data-sem="${semKey}"][data-idx="${idx + 1}"]`);
              if (newSubjInput) newSubjInput.focus();
            }, 50);
          }
          return;
        }

        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          if (userSheetData && userSheetData[activeSheetYear] && userSheetData[activeSheetYear][semKey]) {
            const snapshot = JSON.stringify(userSheetData);
            const removed = userSheetData[activeSheetYear][semKey][idx];
            const label = removed && removed.name ? `Removed ${removed.name}` : 'Removed subject row';
            userSheetData[activeSheetYear][semKey].splice(idx, 1);
            if (userSheetData[activeSheetYear][semKey].length === 0) {
              userSheetData[activeSheetYear][semKey].push({
                name: '', prelim: '', midterm: '', final: '', grade: '', units: ''
              });
            }
            saveSheetData();
            renderSheetView();
            showSheetUndoToast(label, snapshot);
            setTimeout(() => {
              const targetIdx = Math.max(0, idx - 1);
              const prevUnitsInput = document.querySelector(`input[data-field="units"][data-sem="${semKey}"][data-idx="${targetIdx}"]`);
              if (prevUnitsInput) prevUnitsInput.focus();
            }, 50);
          }
          return;
        }
      }
    });

    // Sheet Table Input Event Listeners
    document.addEventListener('input', (e) => {
      const target = e.target;
      if (target && target.dataset && target.dataset.field && target.dataset.sem) {
        const semKey = target.dataset.sem;
        const idx = parseInt(target.dataset.idx, 10);
        const field = target.dataset.field;

        // Strip '+' and '-' if pasted into units
        if (field === 'units') {
          if (target.value.includes('+') || target.value.includes('-')) {
            target.value = target.value.replace(/[\+\-]/g, '');
          }
        }

        // Dynamically update data-len on subject input for shrink-to-fit
        if (field === 'name') {
          const valLen = target.value.length;
          target.dataset.len = valLen > 22 ? 'xlong' : (valLen > 15 ? 'long' : (valLen > 10 ? 'med' : 'normal'));
          target.title = target.value;
        }

        if (userSheetData && userSheetData[activeSheetYear] && userSheetData[activeSheetYear][semKey]) {
          const row = userSheetData[activeSheetYear][semKey][idx];
          if (row) {
            if ((field === 'prelim' || field === 'midterm' || field === 'final') && parseFloat(target.value) < 0) {
              target.value = '0';
            }
            row[field] = target.value;
            if (field === 'prelim' || field === 'midterm' || field === 'final') {
              row.grade = '';
            }
            saveSheetData();
            updateSheetCalculationsOnly();
          }
        }
      }
    });

    // Sheet Row Delete & Add Events & Column Hide Click
    document.addEventListener('click', (e) => {
      // Column Header Click to Hide
      const thCol = e.target.closest('th.col-clickable');
      if (thCol && thCol.dataset.col) {
        const card = thCol.closest('.semester-card');
        const semKey = card ? (card.id === 'sem2-card' ? 'sem2' : card.id === 'summer-card' ? 'summer' : 'sem1') : 'sem1';
        toggleHideColumn(thCol.dataset.col, semKey);
        return;
      }

      const removeBtn = e.target.closest('.remove-sheet-row');
      if (removeBtn) {
        const semKey = removeBtn.dataset.sem;
        const idx = parseInt(removeBtn.dataset.idx, 10);
        if (userSheetData && userSheetData[activeSheetYear] && userSheetData[activeSheetYear][semKey]) {
          const snapshot = JSON.stringify(userSheetData);
          const removed = userSheetData[activeSheetYear][semKey][idx];
          const label = removed && removed.name ? `Removed ${removed.name}` : 'Removed subject row';
          userSheetData[activeSheetYear][semKey].splice(idx, 1);
          saveSheetData();
          renderSheetView();
          showSheetUndoToast(label, snapshot);
        }
      }
    });

    document.getElementById('btn-add-sem1-row').addEventListener('click', () => {
      if (!userSheetData || !userSheetData[activeSheetYear]) return;
      userSheetData[activeSheetYear].sem1.push({ name: '', prelim: '', midterm: '', final: '', grade: '', units: '' });
      saveSheetData();
      renderSheetView();
    });

    document.getElementById('btn-add-sem2-row').addEventListener('click', () => {
      if (!userSheetData || !userSheetData[activeSheetYear]) return;
      userSheetData[activeSheetYear].sem2.push({ name: '', prelim: '', midterm: '', final: '', grade: '', units: '' });
      saveSheetData();
      renderSheetView();
    });

    const btnAddSummerRow = document.getElementById('btn-add-summer-row');
    if (btnAddSummerRow) {
      btnAddSummerRow.addEventListener('click', () => {
        if (!userSheetData || !userSheetData[activeSheetYear]) return;
        if (!userSheetData[activeSheetYear].summer) {
          userSheetData[activeSheetYear].summer = [];
        }
        userSheetData[activeSheetYear].summer.push({ name: '', prelim: '', midterm: '', final: '', grade: '', units: '' });
        saveSheetData();
        renderSheetView();
      });
    }

    const btnAddYear = document.getElementById('btn-add-year-tab');
    if (btnAddYear) {
      btnAddYear.addEventListener('click', () => {
        const name = prompt("Enter new Academic Year / Sheet name (e.g. 4th Year, Summer Term):");
        if (name && name.trim()) {
          const cleanName = name.trim();
          if (!userSheetData[cleanName]) {
            userSheetData[cleanName] = {
              sem1: [{ name: '', prelim: '', midterm: '', final: '', grade: '', units: 3 }],
              sem2: [{ name: '', prelim: '', midterm: '', final: '', grade: '', units: 3 }]
            };
            activeSheetYear = cleanName;
            localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
            saveSheetData();
            renderSheetView();
          }
        }
      });
    }

    // Export CSV
    const btnExportCsv = document.getElementById('btn-export-sheet-csv');
    if (btnExportCsv) {
      btnExportCsv.addEventListener('click', () => {
        if (!userSheetData || !userSheetData[activeSheetYear]) return;
        const data = userSheetData[activeSheetYear];
        let csv = `Academic Year: ${activeSheetYear}\n\nFirst Semester\nSubject,Prelims,Midterms,Finals,Grade,Units\n`;
        data.sem1.forEach(r => {
          const g = computeRowGrade(r);
          csv += `"${r.name || ''}",${r.prelim || ''},${r.midterm || ''},${r.final || ''},${!isNaN(g) ? g.toFixed(2) : ''},${r.units || 0}\n`;
        });
        csv += `\nSecond Semester\nSubject,Prelims,Midterms,Finals,Grade,Units\n`;
        data.sem2.forEach(r => {
          const g = computeRowGrade(r);
          csv += `"${r.name || ''}",${r.prelim || ''},${r.midterm || ''},${r.final || ''},${!isNaN(g) ? g.toFixed(2) : ''},${r.units || 0}\n`;
        });
        if (data.summer && activeSheetYear === '4th Year') {
          csv += `\nSummer\nSubject,Prelims,Midterms,Finals,Grade,Units\n`;
          data.summer.forEach(r => {
            const g = computeRowGrade(r);
            csv += `"${r.name || ''}",${r.prelim || ''},${r.midterm || ''},${r.final || ''},${!isNaN(g) ? g.toFixed(2) : ''},${r.units || 0}\n`;
          });
        }

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `TIP_Grades_${activeSheetYear.replace(/\s+/g, '_')}.csv`;
        link.click();
      });
    }

    // View Navigation Switching
    
    // View Navigation Switching (Calculator vs GWA Sheet)
    const btnViewToggle = document.getElementById('btn-view-toggle');
    const btnViewCalc = btnViewToggle;
    const btnViewSheet = btnViewToggle;
    const btnHeaderCalc = document.getElementById('btn-header-calc');
    const calcContainer = document.getElementById('calc-view-container');
    const sheetContainer = document.getElementById('sheet-view-container');

    let currentActiveView = document.documentElement.getAttribute('data-active-view') || 'calc';
    const viewScrollPositions = { calc: 0, sheet: 0 };

    function switchView(viewName, animated = true) {
      const prevView = currentActiveView;
      if (prevView && prevView !== viewName) {
        viewScrollPositions[prevView] = window.scrollY || document.documentElement.scrollTop || 0;
      }
      currentActiveView = viewName;

      document.body.classList.toggle('view-sheet', viewName === 'sheet');
      document.body.classList.toggle('view-calc', viewName === 'calc');
      document.documentElement.classList.toggle('view-sheet', viewName === 'sheet');
      document.documentElement.classList.toggle('view-calc', viewName === 'calc');
      document.body.setAttribute('data-view', viewName);
      document.documentElement.setAttribute('data-active-view', viewName);
      const headerSchemeEl = document.getElementById('header-scheme-dropdown');

      if (btnViewToggle) {
        btnViewToggle.textContent = viewName === 'sheet' ? 'GWA Sheet' : 'Calculator';
        btnViewToggle.setAttribute('data-view', viewName);
        btnViewToggle.setAttribute('title', viewName === 'sheet' ? 'Click to Switch to Calculator (Ctrl + Shift + ←)' : 'Click to Switch to GWA Sheet (Ctrl + Shift + →)');
        btnViewToggle.classList.add('active');
      }
      if (btnHeaderCalc) btnHeaderCalc.classList.toggle('active', viewName === 'calc');

      calcContainer.style.display = viewName === 'calc' ? '' : 'none';
      sheetContainer.style.display = viewName === 'sheet' ? 'flex' : 'none';

      // Smooth animated view transitions
      if (animated && prevView !== viewName) {
        calcContainer.classList.remove('view-animate-in-left', 'view-animate-in-right');
        sheetContainer.classList.remove('view-animate-in-left', 'view-animate-in-right');

        if (viewName === 'sheet') {
          sheetContainer.classList.add('view-animate-in-right');
        } else if (viewName === 'calc') {
          calcContainer.classList.add('view-animate-in-left');
        }

        setTimeout(() => {
          calcContainer.classList.remove('view-animate-in-left', 'view-animate-in-right');
          sheetContainer.classList.remove('view-animate-in-left', 'view-animate-in-right');
        }, 320);
      }

      if (viewName === 'sheet') {
        if (headerSchemeEl) headerSchemeEl.style.display = 'inline-flex';
        renderSheetView();
        if (typeof resetSheetIdleTimer === 'function') resetSheetIdleTimer();
      } else {
        if (headerSchemeEl) {
          headerSchemeEl.style.display = 'none';
          headerSchemeEl.removeAttribute('open');
        }
        if (typeof resetSheetIdleTimer === 'function') resetSheetIdleTimer();
      }

      localStorage.setItem('tip_gc_active_view', viewName);
      if (history.replaceState) {
        history.replaceState(null, '', '#' + viewName);
      } else {
        window.location.hash = viewName;
      }
      const savedY = viewScrollPositions[viewName] || 0;
      window.scrollTo(0, savedY);
      document.body.scrollTop = savedY;
      document.documentElement.scrollTop = savedY;
    }

    if (btnViewToggle) {
      btnViewToggle.addEventListener('click', () => {
        switchView(currentActiveView === 'calc' ? 'sheet' : 'calc');
      });
    }
    if (btnHeaderCalc) {
      btnHeaderCalc.addEventListener('click', () => switchView('calc'));
    }

    // ==========================================================================
    // POP-UP BRAND NAVIGATION CONTROLLER
    // ==========================================================================
    function initBrandNavPopup() {
      const trigger = document.getElementById('brand-nav-trigger');
      const popup = document.getElementById('brand-nav-popup');
      const calcItem = document.getElementById('btn-header-calc');

      if (!trigger || !popup) return;

      // Portal popup + blurred backdrop to body so position:fixed centers on true viewport
      let backdrop = document.getElementById('brand-nav-backdrop');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'brand-nav-backdrop';
        backdrop.className = 'brand-nav-backdrop';
        document.body.appendChild(backdrop);
      }
      if (popup.parentElement !== document.body) {
        document.body.appendChild(popup);
      }

      function togglePopup(open) {
        const willOpen = open !== undefined ? open : !popup.classList.contains('is-open');
        popup.classList.toggle('is-open', willOpen);
        backdrop.classList.toggle('is-open', willOpen);
        popup.setAttribute('aria-hidden', willOpen ? 'false' : 'true');
        trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      }

      backdrop.addEventListener('click', () => togglePopup(false));

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopup();
      });

      if (calcItem) {
        calcItem.addEventListener('click', (e) => {
          e.preventDefault();
          switchView('calc');
          togglePopup(false);
        });
      }

      document.addEventListener('click', (e) => {
        if (popup.classList.contains('is-open')) {
          if (!popup.contains(e.target) && !trigger.contains(e.target)) {
            togglePopup(false);
          }
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && popup.classList.contains('is-open')) {
          togglePopup(false);
          trigger.focus();
        }
      });
    }

    initBrandNavPopup();

    // ==========================================================================
    // Touch Swipe Left / Right to Switch Calculator & GWA Sheet Views
    // ==========================================================================
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let touchCanSwipe = false;

    window.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) {
        touchCanSwipe = false;
        return;
      }
      // Never hijack interaction on editable inputs, dropdowns, or horizontal scroll containers
      if (e.target.closest('input, textarea, select, .scheme-dropdown-content, .sem-dropdown-container, .sem-dropdown-menu, .year-dropdown-container, .year-dropdown-menu, .brand-nav-popup')) {
        touchCanSwipe = false;
        return;
      }
      const touch = e.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchStartTime = Date.now();
      touchCanSwipe = true;
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
      if (!touchCanSwipe || !e.changedTouches || e.changedTouches.length === 0) return;
      touchCanSwipe = false;

      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - touchStartX;
      const deltaY = touch.clientY - touchStartY;
      const duration = Date.now() - touchStartTime;

      // Swipe criteria:
      // 1. Min horizontal distance: 45px
      // 2. Clear horizontal swipe intent (|deltaX| > 1.35 * |deltaY|)
      // 3. Fast enough gesture (within 600ms)
      if (Math.abs(deltaX) >= 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35 && duration <= 600) {
        const activeView = document.documentElement.getAttribute('data-active-view') || 'calc';

        // Swiping Left (finger moves right-to-left): switch Calculator -> GWA Sheet
        if (deltaX < 0 && activeView === 'calc') {
          switchView('sheet', true);
        }
        // Swiping Right (finger moves left-to-right): switch GWA Sheet -> Calculator
        else if (deltaX > 0 && activeView === 'sheet') {
          switchView('calc', true);
        }
        // Rubber band past the edge when already at boundary
        else if (deltaX > 0 && activeView === 'calc') {
          triggerRubberBand(calcContainer, 'right');
        } else if (deltaX < 0 && activeView === 'sheet') {
          triggerRubberBand(sheetContainer, 'left');
        }
      }
    }, { passive: true });

    window.addEventListener('touchcancel', () => {
      touchCanSwipe = false;
    }, { passive: true });

    // ==========================================================================
    // Fully Disable Double-Click & Double-Tap Zoom (Mobile & Desktop)
    // ==========================================================================
    // 1. Prevent native double-click zoom
    window.addEventListener('dblclick', (e) => {
      e.preventDefault();
    }, { passive: false });

    // 2. Prevent mobile browser double-tap zoom while keeping button responsiveness
    let lastTapTime = 0;
    document.addEventListener('touchend', (e) => {
      const currentTime = Date.now();
      if (currentTime - lastTapTime <= 300) {
        if (!e.target.closest('input[type="text"], input[type="number"], textarea')) {
          e.preventDefault();
          const clickable = e.target.closest('button, a, [role="button"], .segmented-label, .view-nav-btn, .year-tab, .semester-tab');
          if (clickable) {
            clickable.click();
          }
        }
      }
      lastTapTime = currentTime;
    }, { passive: false });

    // 3. iOS Safari Pinch-to-Zen Mode Gestures
    let iosGestureTriggered = false;
    document.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      iosGestureTriggered = false;
    }, { passive: false });

    document.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (iosGestureTriggered) return;
      const now = Date.now();
      if (now - lastZenToggleTime < 450) return;

      if (e.scale < 0.82) {
        // Pinch IN -> Enter Zen Mode
        iosGestureTriggered = true;
        toggleZenMode();
      } else if (e.scale > 1.22) {
        // Pinch OUT -> Exit Zen Mode
        iosGestureTriggered = true;
        if (isZenModeActive()) {
          exitZenMode();
        }
      }
    }, { passive: false });

    document.addEventListener('gestureend', (e) => {
      e.preventDefault();
      iosGestureTriggered = false;
    }, { passive: false });

    // 4. Reset viewport zoom if device restored a previously zoomed state
    function enforceInitialScale() {
      const vp = document.querySelector('meta[name="viewport"]');
      if (vp) {
        vp.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
      }
    }
    window.addEventListener('pageshow', enforceInitialScale);
    window.addEventListener('orientationchange', enforceInitialScale);

    const earlyView = (window.location.hash && (window.location.hash === '#sheet' || window.location.hash === '#calc'))
      ? window.location.hash.replace('#', '')
      : (localStorage.getItem('tip_gc_active_view') || 'calc');

    initUserProfilesAndSubjects();
    if (activeUser !== 'No Profile') {
      loadUserData(activeUser);
    }
    initFirebase();
    setTimeout(() => { hasReceivedInitialCloudData = true; }, 3000);

    // Restore last viewed tab/page on refresh
    switchView(earlyView === 'sheet' ? 'sheet' : 'calc', false);

    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#sheet') switchView('sheet');
      else if (window.location.hash === '#calc') switchView('calc');
    });

    // Instant Top / Bottom Scroll on Mouse Wheel (Single tick triggers PageDown / PageUp)
    function scrollToTop() {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }

    function scrollToBottom() {
      const bottom = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.offsetHeight,
        document.body.clientHeight,
        document.documentElement.clientHeight,
        99999
      );
      window.scrollTo(0, bottom);
      document.documentElement.scrollTop = bottom;
      document.body.scrollTop = bottom;
    }

    window.addEventListener('keydown', (e) => {
      const activeEl = document.activeElement;
      const activeTag = activeEl ? activeEl.tagName.toLowerCase() : '';

      // Pressing Enter in Calculator mode triggers Compute Minimum
      if (e.key === 'Enter') {
        if (document.getElementById('app-confirm-modal')?.classList.contains('open')) {
          return;
        }
        const currentActiveView = localStorage.getItem('tip_gc_active_view') || 'calc';
        if (currentActiveView === 'calc') {
          if (activeTag === 'input' || activeTag === 'select') {
            activeEl.blur();
          }
          computeMinimumExamNeeded();
          return;
        }
      }

      // Pressing Enter or Escape exits focus (blurs) from any input or select
      if ((e.key === 'Enter' || e.key === 'Escape') && (activeTag === 'input' || activeTag === 'select')) {
        activeEl.blur();
        return;
      }

      // 1. Ctrl + Shift + Left/Right Arrow: Switch Between Main Views (Calculator vs GWA Sheet)
      if (e.ctrlKey && e.shiftKey) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          switchView('sheet');
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          switchView('calc');
          return;
        }
      }

      // 2. Ctrl + Left/Right Arrow (without Shift): Switch Year Level (in GWA Sheet View)
      if (e.ctrlKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const currentActiveView = localStorage.getItem('tip_gc_active_view') || 'calc';
        if (currentActiveView === 'sheet' && activeTag !== 'input' && activeTag !== 'select') {
          const yearOrder = ['4th Year', '3rd Year', '2nd Year', '1st Year'];
          if (userSheetData) {
            const sortedKeys = Object.keys(userSheetData).sort((a, b) => {
              const idxA = yearOrder.indexOf(a);
              const idxB = yearOrder.indexOf(b);
              if (idxA !== -1 && idxB !== -1) return idxA - idxB;
              if (idxA !== -1) return -1;
              if (idxB !== -1) return 1;
              return a.localeCompare(b);
            });

            const currentIdx = sortedKeys.indexOf(activeSheetYear);
            if (currentIdx !== -1) {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                const newIdx = Math.max(0, currentIdx - 1);
                if (newIdx !== currentIdx) {
                  activeSheetYear = sortedKeys[newIdx];
                  localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
                  renderSheetView();
                }
                return;
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                const newIdx = Math.min(sortedKeys.length - 1, currentIdx + 1);
                if (newIdx !== currentIdx) {
                  activeSheetYear = sortedKeys[newIdx];
                  if (activeSheetYear !== '4th Year' && activeSemester === 'summer') {
                    activeSemester = 'sem1';
                    localStorage.setItem('tip_gc_active_sheet_sem', 'sem1');
                  }
                  localStorage.setItem('tip_gc_active_sheet_year', activeSheetYear);
                  renderSheetView();
                }
                return;
              }
            }
          }
        }
      }

      // 3. Shift + Left/Right Arrow (without Ctrl): Switch Semester (in GWA Sheet View)
      if (e.shiftKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const currentActiveView = localStorage.getItem('tip_gc_active_view') || 'calc';
        if (currentActiveView === 'sheet' && activeTag !== 'input' && activeTag !== 'select') {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (activeSheetYear === '4th Year' && activeSemester === 'summer') {
              activeSemester = 'sem2';
            } else {
              activeSemester = 'sem1';
            }
            localStorage.setItem('tip_gc_active_sheet_sem', activeSemester);
            renderSheetView();
            return;
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (activeSheetYear === '4th Year' && activeSemester === 'sem2') {
              activeSemester = 'summer';
            } else if (activeSemester === 'sem1') {
              activeSemester = 'sem2';
            }
            localStorage.setItem('tip_gc_active_sheet_sem', activeSemester);
            renderSheetView();
            return;
          }
        }
      }

      if (e.key === 'PageDown' || (e.key === 'End' && activeTag !== 'input' && activeTag !== 'select')) {
        e.preventDefault();
        scrollToBottom();
      } else if (e.key === 'PageUp' || (e.key === 'Home' && activeTag !== 'input' && activeTag !== 'select')) {
        e.preventDefault();
        scrollToTop();
      }
    });

    // Disable trackpad pinch-to-zoom and mouse scroll wheel altering input numbers
    let trackpadPinchAccum = 0;
    let trackpadPinchTimer = null;

    window.addEventListener('wheel', (e) => {
      // 1. Trackpad pinch gestures (pinch-to-zoom sends Ctrl + Wheel) -> Pinch to Zen Mode
      if (e.ctrlKey) {
        e.preventDefault();
        trackpadPinchAccum += e.deltaY;
        clearTimeout(trackpadPinchTimer);
        trackpadPinchTimer = setTimeout(() => { trackpadPinchAccum = 0; }, 260);

        const now = Date.now();
        if (now - lastZenToggleTime > 450) {
          if (trackpadPinchAccum > 25) {
            // Trackpad pinch IN (deltaY > 0)
            trackpadPinchAccum = 0;
            toggleZenMode();
          } else if (trackpadPinchAccum < -25) {
            // Trackpad pinch OUT (deltaY < 0)
            trackpadPinchAccum = 0;
            if (isZenModeActive()) {
              exitZenMode();
            }
          }
        }
        return;
      }

      // 2. Disable mouse scroll wheel / trackpad scrolling from modifying ANY input values
      if (e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        return;
      }

      // 3. If any modal is currently visible/open, do not jump-scroll the background page
      const isAnyModalOpen = document.querySelector('.profile-modal-overlay.open, .profile-modal-overlay[style*="display: flex"], .custom-modal-backdrop.open');
      if (isAnyModalOpen) {
        // If the wheel event is inside the profile modal list, allow native container scroll
        if (e.target && e.target.closest('.profile-modal-list')) {
          return;
        }
        // If hovering over any part of the modal dialog, scroll the list smoothly
        const list = isAnyModalOpen.querySelector('.profile-modal-list');
        if (list && e.target && e.target.closest('.profile-modal-dialog')) {
          list.scrollTop += e.deltaY;
          e.preventDefault();
          return;
        }
        // Otherwise prevent scrolling background page while a modal is open
        e.preventDefault();
        return;
      }

      // 4. If user is inside an overflow scrollable table or dropdown, allow internal scrolling
      if (e.target && (
        e.target.closest('.sheet-table-wrapper') || 
        e.target.closest('.scheme-dropdown-content') ||
        e.target.closest('.profile-modal-list') ||
        e.target.closest('.profile-modal-dialog') ||
        e.target.closest('#card-cs-section')
      )) {
        return;
      }

      // 5. Prevent page scrolling in full-viewport fit views
      e.preventDefault();
    }, { passive: false, capture: true });

    // Safeguard: Blur focused number inputs whenever a wheel action begins so background scrolls can't mutate them
    window.addEventListener('wheel', () => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT' && (document.activeElement.type === 'number' || document.activeElement.classList.contains('num-input'))) {
        document.activeElement.blur();
      }
    }, { passive: true });

    // Multi-touch Pinch to Zen Mode (iOS, Android, iPad, touchscreens)
    let touchPinchStartDist = 0;
    let touchPinchActive = false;
    let touchPinchTriggered = false;

    function getTouchDistance(touches) {
      if (!touches || touches.length < 2) return 0;
      return Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      );
    }

    document.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 2) {
        touchPinchStartDist = getTouchDistance(e.touches);
        touchPinchActive = true;
        touchPinchTriggered = false;
      } else if (e.touches && e.touches.length > 2) {
        touchPinchActive = false;
      }
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        // Prevent default browser multi-touch zoom / scale
        e.preventDefault();

        if (touchPinchActive && !touchPinchTriggered && e.touches.length === 2) {
          const currentDist = getTouchDistance(e.touches);
          if (touchPinchStartDist > 0) {
            const diff = currentDist - touchPinchStartDist;
            const ratio = currentDist / touchPinchStartDist;
            const now = Date.now();

            if (now - lastZenToggleTime > 450) {
              // Pinch IN: fingers moving closer together
              if (diff < -28 || ratio < 0.84) {
                touchPinchTriggered = true;
                toggleZenMode();
              }
              // Pinch OUT: fingers spreading apart
              else if (diff > 28 || ratio > 1.20) {
                touchPinchTriggered = true;
                if (isZenModeActive()) {
                  exitZenMode();
                }
              }
            }
          }
        }
      }
    }, { passive: false });

    ['touchend', 'touchcancel'].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        if (!e.touches || e.touches.length < 2) {
          touchPinchActive = false;
          touchPinchStartDist = 0;
          touchPinchTriggered = false;
        }
      }, { passive: true });
    });

    // Keyboard Shortcuts & System-Switch Listeners for Zen Mode
    window.addEventListener('keydown', (e) => {
      const activeTag = (document.activeElement && document.activeElement.tagName) || '';
      const isEditingField = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if (isZenModeActive()) {
        const isModifierOrNav = e.key === 'Alt' || e.key === 'Tab' || e.key === 'Meta' || e.key === 'OS' || e.key === 'Shift' || e.altKey || e.metaKey;
        const isExitKey = !isEditingField && (e.key === 'Escape' || e.key === 's' || e.key === 'S');
        if (isModifierOrNav || isExitKey) {
          if (e.key === 'Escape') e.preventDefault();
          exitZenMode();
          return;
        }
      }

      if (isEditingField) return;

      if ((e.key === 'z' || e.key === 'Z') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        toggleZenMode();
      }
    });

    window.addEventListener('blur', () => {
      if (isZenModeActive()) exitZenMode();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && isZenModeActive()) exitZenMode();
    });

    // ==========================================================================
    // HIGH-CRAFT MICRO-INTERACTIONS & TRANSITIONS ENGINE
    // ==========================================================================
    function updateWeightProgressAndEmptyState() {
      const cats = [...document.querySelectorAll('#categories .category')];
      const existingEmpty = document.getElementById('cs-empty-state');
      if (cats.length === 0) {
        if (!existingEmpty && categoriesEl) {
          const empty = document.createElement('div');
          empty.id = 'cs-empty-state';
          empty.className = 'cs-empty-state';
          empty.innerHTML = `
            <div class="cs-empty-state-title">No Class Standing categories yet</div>
            <p class="cs-empty-state-desc">Add categories like Assessment Tasks (70%) and Quizzes (30%) so your total weight reaches 100%.</p>
          `;
          categoriesEl.appendChild(empty);
        }
      } else if (existingEmpty) {
        existingEmpty.remove();
      }

      const sumW = cats.reduce((acc, c) => acc + (parseFloat(c.querySelector('.cat-weight')?.value) || 0), 0);
      const meter = document.getElementById('cs-weight-meter');
      const txt = document.getElementById('cs-weight-meter-text');
      const computeBtn = document.getElementById('compute');
      if (meter && txt) {
        const wasExact = meter.classList.contains('is-exact');
        const hadInit = meter.dataset.hcInit === '1';
        const isExact = Math.abs(sumW - 100) < 0.01 && cats.length > 0;
        const isOver = sumW > 100.01;
        const isNear = !isExact && !isOver && sumW >= 80;
        const clampedPct = Math.max(0, Math.min(100, Math.round(sumW)));
        meter.style.setProperty('--weight-pct', `${clampedPct}%`);
        meter.classList.toggle('is-exact', isExact);
        meter.classList.toggle('is-over', isOver);
        meter.classList.toggle('is-near', isNear);
        if (isExact) {
          txt.textContent = '100% Ready';
          meter.title = 'Category weights total 100% — ready to compute';
          if (hadInit && !wasExact) triggerLiquidSlosh(meter);
        } else if (isOver) {
          const over = (sumW - 100).toFixed(0);
          txt.textContent = `${sumW.toFixed(0)}% • -${over}%`;
          meter.title = `Weights are ${over}% over 100% — reduce a category weight`;
        } else {
          const rem = (100 - sumW).toFixed(0);
          txt.textContent = `${sumW.toFixed(0)}% • ${rem}% left`;
          meter.title = `Add ${rem}% more weight across categories to reach 100%`;
        }
        meter.dataset.hcInit = '1';
      }
      if (computeBtn) {
        if (cats.length === 0) {
          computeBtn.title = 'Add at least one Class Standing category first';
        } else if (Math.abs(sumW - 100) >= 0.01) {
          const diff = 100 - sumW;
          computeBtn.title = diff > 0
            ? `Category weights at ${sumW.toFixed(0)}% — add ${diff.toFixed(0)}% more to reach 100%`
            : `Category weights at ${sumW.toFixed(0)}% — reduce by ${Math.abs(diff).toFixed(0)}% to reach 100%`;
        } else {
          computeBtn.title = 'Compute minimum exam score needed for your Target Grade';
        }
      }
    }

    function hcReducedMotion() {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function runDarkModeWipe(originEl, applyChange) {
      if (hcReducedMotion() || typeof document.startViewTransition !== 'function') {
        applyChange();
        return;
      }
      const rect = originEl ? originEl.getBoundingClientRect() : null;
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 28;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight - 28;
      const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      try {
        const transition = document.startViewTransition(() => applyChange());
        transition.ready.then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`] },
            { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
          );
        }).catch(() => {});
      } catch (_) {
        applyChange();
      }
    }

    function setOdometerValue(el, nextText) {
      if (!el) return;
      const str = String(nextText);
      if (el.dataset.odoVal === str) return;
      const hadPrior = el.dataset.odoVal !== undefined;
      el.dataset.odoVal = str;
      el.setAttribute('aria-label', str);

      if (hcReducedMotion() || !hadPrior || !/\d/.test(str)) {
        el.textContent = str;
        return;
      }

      const chars = [...str];
      const existingWrap = el.querySelector(':scope > .hc-odo');
      const existingNodes = existingWrap ? [...existingWrap.children] : [];
      const canReuse = existingWrap && existingNodes.length === chars.length &&
        chars.every((ch, i) => (/\d/.test(ch)) === existingNodes[i].classList.contains('hc-odo-col'));

      if (canReuse) {
        chars.forEach((ch, i) => {
          if (/\d/.test(ch)) {
            const strip = existingNodes[i].firstElementChild;
            if (strip) strip.style.transform = `translate3d(0, -${Number(ch) * 10}%, 0)`;
          } else {
            existingNodes[i].textContent = ch;
          }
        });
        return;
      }

      const wrap = document.createElement('span');
      wrap.className = 'hc-odo';
      wrap.setAttribute('aria-hidden', 'true');
      const stripsToAnimate = [];
      chars.forEach((ch) => {
        if (/\d/.test(ch)) {
          const col = document.createElement('span');
          col.className = 'hc-odo-col';
          const strip = document.createElement('span');
          strip.className = 'hc-odo-strip';
          strip.innerHTML = '<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>';
          const targetDigit = Number(ch);
          const startDigit = (targetDigit + 9) % 10;
          strip.style.transform = `translate3d(0, -${startDigit * 10}%, 0)`;
          col.appendChild(strip);
          wrap.appendChild(col);
          stripsToAnimate.push({ strip, targetDigit });
        } else {
          const st = document.createElement('span');
          st.className = 'hc-odo-static';
          st.textContent = ch;
          wrap.appendChild(st);
        }
      });
      el.innerHTML = '';
      el.appendChild(wrap);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          stripsToAnimate.forEach(({ strip, targetDigit }) => {
            strip.style.transform = `translate3d(0, -${targetDigit * 10}%, 0)`;
          });
        });
      });
    }

    function animateTextDecode(el, finalText, fixedPrefix = '') {
      if (!el) return;
      if (hcReducedMotion()) {
        el.textContent = finalText;
        return;
      }
      if (el._decodeRaf) cancelAnimationFrame(el._decodeRaf);
      const pool = '0123456789.';
      const targetTail = finalText.slice(fixedPrefix.length);
      const start = performance.now();
      const duration = 200;
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const locked = Math.floor(p * targetTail.length);
        let out = fixedPrefix;
        for (let i = 0; i < targetTail.length; i++) {
          if (i < locked || targetTail[i] === ' ') out += targetTail[i];
          else out += pool[Math.floor(Math.random() * pool.length)];
        }
        el.textContent = out;
        if (p < 1) {
          el._decodeRaf = requestAnimationFrame(tick);
        } else {
          el.textContent = finalText;
          el._decodeRaf = null;
        }
      };
      el._decodeRaf = requestAnimationFrame(tick);
    }

    function triggerPulseConfirm(el) {
      if (!el || hcReducedMotion()) return;
      el.classList.remove('hc-pulse-confirm');
      void el.offsetWidth;
      el.classList.add('hc-pulse-confirm');
      setTimeout(() => el.classList.remove('hc-pulse-confirm'), 520);
    }

    function triggerInlineShake(el) {
      if (!el || hcReducedMotion()) return;
      el.classList.remove('hc-shake');
      void el.offsetWidth;
      el.classList.add('hc-shake');
      setTimeout(() => el.classList.remove('hc-shake'), 400);
    }

    function triggerSquash(el) {
      if (!el || hcReducedMotion()) return;
      el.classList.remove('hc-squash');
      void el.offsetWidth;
      el.classList.add('hc-squash');
      setTimeout(() => el.classList.remove('hc-squash'), 340);
    }

    function triggerLiquidSlosh(el) {
      if (!el || hcReducedMotion()) return;
      el.classList.remove('hc-liquid-slosh');
      void el.offsetWidth;
      el.classList.add('hc-liquid-slosh');
      setTimeout(() => el.classList.remove('hc-liquid-slosh'), 640);
    }

    function triggerConfettiBurst(anchorEl) {
      if (hcReducedMotion()) return;
      const r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
      const cx = (r && r.width) ? (r.left + r.width / 2) : (window.innerWidth / 2);
      const cy = (r && r.height) ? (r.top + r.height / 2) : (window.innerHeight * 0.42);
      const colors = ['#10b981', '#34d399', '#f97316', '#fbbf24', '#38bdf8', '#a78bfa'];
      for (let i = 0; i < 16; i++) {
        const piece = document.createElement('span');
        piece.className = 'hc-confetti-piece';
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
        const speed = 42 + Math.random() * 64;
        piece.style.left = `${cx}px`;
        piece.style.top = `${cy}px`;
        piece.style.background = colors[i % colors.length];
        piece.style.setProperty('--cx', `${(Math.cos(angle) * speed).toFixed(1)}px`);
        piece.style.setProperty('--cy', `${(Math.sin(angle) * speed + 28 + Math.random() * 24).toFixed(1)}px`);
        piece.style.setProperty('--cr', `${((Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 260)).toFixed(0)}deg`);
        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 820);
      }
    }

    var _hcPeakEndEl = null;
    function showPeakEndCard({ hero = 'Done!', sub = '', pill = '', okText = 'Done' } = {}) {
      if (!_hcPeakEndEl) {
        _hcPeakEndEl = document.createElement('div');
        _hcPeakEndEl.className = 'hc-peak-end-overlay';
        _hcPeakEndEl.setAttribute('role', 'dialog');
        _hcPeakEndEl.setAttribute('aria-modal', 'true');
        document.body.appendChild(_hcPeakEndEl);
      }
      const close = () => {
        if (!_hcPeakEndEl) return;
        _hcPeakEndEl.classList.remove('is-open');
        document.removeEventListener('keydown', onKey);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      _hcPeakEndEl.innerHTML = `
        <div class="hc-peak-end-card">
          <div class="hc-peak-end-badge">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              <polyline class="hc-check-path" points="20 6 9 17 4 12"></polyline>
            </svg>
          </div>
          <h3 class="hc-peak-end-hero">${hero}</h3>
          ${sub ? `<p class="hc-peak-end-sub">${sub}</p>` : ''}
          ${pill ? `<div class="hc-peak-end-pill">${pill}</div>` : ''}
          <button type="button" class="hc-peak-end-done">${okText}</button>
        </div>
      `;
      _hcPeakEndEl.onclick = (e) => { if (e.target === _hcPeakEndEl) close(); };
      const doneBtn = _hcPeakEndEl.querySelector('.hc-peak-end-done');
      if (doneBtn) doneBtn.onclick = close;
      document.addEventListener('keydown', onKey);
      requestAnimationFrame(() => {
        _hcPeakEndEl.classList.add('is-open');
        const badge = _hcPeakEndEl.querySelector('.hc-peak-end-badge');
        if (badge) triggerConfettiBurst(badge);
        if (doneBtn) doneBtn.focus();
      });
    }

    function triggerRubberBand(el, dir) {
      if (!el || hcReducedMotion()) return;
      const cls = dir === 'left' ? 'hc-rubber-left' : 'hc-rubber-right';
      el.classList.remove('hc-rubber-left', 'hc-rubber-right');
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), 420);
    }

    function collapseAndRemove(el, onDone) {
      if (!el) return;
      if (el.dataset.hcRemoving === '1') return;
      el.dataset.hcRemoving = '1';
      if (hcReducedMotion()) {
        el.remove();
        if (onDone) onDone();
        return;
      }
      el.style.maxHeight = `${el.offsetHeight}px`;
      el.classList.add('hc-collapsing');
      void el.offsetHeight;
      requestAnimationFrame(() => {
        el.classList.add('hc-collapsed');
      });
      setTimeout(() => {
        el.remove();
        if (onDone) onDone();
      }, 225);
    }

    function flashButtonCheckmark(btn, originalLabel) {
      if (!btn || hcReducedMotion()) return;
      if (btn._hcResetTimer) clearTimeout(btn._hcResetTimer);
      const origText = btn.dataset.hcOrigText || originalLabel || btn.textContent.trim();
      btn.dataset.hcOrigText = origText;
      btn.classList.add('hc-btn-done');
      triggerPulseConfirm(btn);
      btn.innerHTML = `<svg class="hc-check-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline class="hc-check-path" points="20 6 9 17 4 12"/></svg>Computed`;
      btn._hcResetTimer = setTimeout(() => {
        btn.classList.remove('hc-btn-done');
        btn.textContent = origText;
        btn._hcResetTimer = null;
      }, 1050);
    }

    // Depth-Scaled Toast Stack
    var hcToastStackEl = null;
    function getToastStack() {
      if (!hcToastStackEl) {
        hcToastStackEl = document.createElement('div');
        hcToastStackEl.className = 'hc-toast-stack';
        hcToastStackEl.setAttribute('aria-live', 'polite');
        document.body.appendChild(hcToastStackEl);
      }
      return hcToastStackEl;
    }

    function layoutToastStack(stack) {
      const items = [...stack.querySelectorAll('.hc-toast-item:not(.is-leaving)')];
      const total = items.length;
      items.forEach((el, idx) => {
        const depth = total - 1 - idx; // 0 = newest (front)
        const scale = Math.max(0.84, 1 - depth * 0.055);
        const y = -(depth * 10);
        const hoverY = -(depth * 52);
        const opacity = depth > 2 ? 0 : Math.max(0.45, 1 - depth * 0.22);
        el.style.setProperty('--toast-scale', scale);
        el.style.setProperty('--toast-y', `${y}px`);
        el.style.setProperty('--toast-hover-y', `${hoverY}px`);
        el.style.setProperty('--toast-opacity', opacity);
        el.style.zIndex = String(100 + idx);
      });
    }

    var _hcActiveUndo = null;
    function showSheetUndoToast(message, snapshotJson) {
      if (!snapshotJson) return;
      showCraftToast(message, 'info', {
        duration: 5000,
        undo: () => {
          try {
            userSheetData = JSON.parse(snapshotJson);
            saveSheetData();
            renderSheetView();
            showCraftToast('Changes undone', 'success');
          } catch (err) {
            console.error('Undo failed:', err);
          }
        }
      });
    }

    // Capture pre-edit snapshot on focus so grade/subject edits get a 5-second Undo toast on commit
    var _sheetFocusSnapshot = null;
    document.addEventListener('focusin', (e) => {
      const target = e.target;
      if (target && target.dataset && target.dataset.field && target.dataset.sem && userSheetData) {
        _sheetFocusSnapshot = JSON.stringify(userSheetData);
      }
    });
    document.addEventListener('change', (e) => {
      const target = e.target;
      if (target && target.dataset && target.dataset.field && target.dataset.sem && _sheetFocusSnapshot) {
        const currentJson = JSON.stringify(userSheetData);
        if (currentJson !== _sheetFocusSnapshot) {
          showSheetUndoToast('Updated grade sheet', _sheetFocusSnapshot);
        }
        _sheetFocusSnapshot = null;
      }
    });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) return;
        if (typeof _hcActiveUndo === 'function') {
          e.preventDefault();
          const fn = _hcActiveUndo;
          _hcActiveUndo = null;
          fn();
        }
      }
    });

    function showCraftToast(message, type = 'info', options = {}) {
      const stack = getToastStack();
      const item = document.createElement('div');
      item.className = `hc-toast-item is-${type}`;
      const iconHtml = type === 'success'
        ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polyline class="hc-check-path" points="20 6 9 17 4 12"/></svg>`
        : type === 'error'
          ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
          : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
      item.innerHTML = `${iconHtml}<span>${message}</span>`;
      stack.appendChild(item);

      let undoHandler = typeof options.undo === 'function' ? options.undo : null;
      const dismiss = () => {
        if (item.classList.contains('is-leaving')) return;
        if (undoHandler && _hcActiveUndo === undoHandler) {
          _hcActiveUndo = null;
        }
        item.classList.add('is-leaving');
        item.classList.remove('is-visible');
        layoutToastStack(stack);
        setTimeout(() => item.remove(), 260);
      };

      if (undoHandler) {
        _hcActiveUndo = undoHandler;
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'toast-undo-btn';
        undoBtn.textContent = 'Undo';
        undoBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const fn = undoHandler;
          undoHandler = null;
          if (_hcActiveUndo === fn) _hcActiveUndo = null;
          dismiss();
          fn();
        });
        item.appendChild(undoBtn);
      }

      item.addEventListener('click', dismiss);

      // Keep stack tidy (max 3 visible)
      const active = [...stack.querySelectorAll('.hc-toast-item:not(.is-leaving)')];
      if (active.length > 3) {
        active[0].click();
      }
      layoutToastStack(stack);
      requestAnimationFrame(() => item.classList.add('is-visible'));
      const duration = typeof options.duration === 'number' ? options.duration : (undoHandler ? 5000 : 2800);
      setTimeout(dismiss, duration);
    }

    // Magnetic Buttons (Fine-pointer desktop only) + Toggle Squash
    (function initHighCraftControls() {
      const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (finePointer && !hcReducedMotion()) {
        const magnetSelectors = ['#compute', '#btn-view-toggle', '#theme-toggle', '#brand-nav-trigger', '#btn-temp-mode'];
        magnetSelectors.forEach((sel) => {
          const btn = document.querySelector(sel);
          if (!btn) return;
          btn.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse') return;
            const r = btn.getBoundingClientRect();
            const dx = Math.max(-4, Math.min(4, ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * 3.5));
            const dy = Math.max(-3.5, Math.min(3.5, ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * 3));
            btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
          });
          btn.addEventListener('pointerleave', () => {
            btn.style.transform = '';
          });
        });
      }

      document.addEventListener('click', (e) => {
        const squashTarget = e.target.closest('#btn-view-toggle, #btn-temp-mode, .year-tab-btn');
        if (squashTarget) triggerSquash(squashTarget);
      });

      // Suppress Android/iOS/iPadOS long-press contextmenu & selection on buttons/dock/modals
      const isEditable = (el) => !!(el && el.closest && el.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'));
      document.addEventListener('contextmenu', (e) => {
        if (!isEditable(e.target) && e.target && e.target.closest && e.target.closest('button, #theme-toggle, .theme-toggle-btn, .brand-nav-btn, .bottom-panel, .profile-modal-overlay, .profile-modal-dialog')) {
          e.preventDefault();
        }
      });
      document.addEventListener('selectstart', (e) => {
        if (!isEditable(e.target)) e.preventDefault();
      });

      // #02 Ripple (delegated, safe ripple hosts only)
      if (!hcReducedMotion()) {
        document.addEventListener('pointerdown', (e) => {
          const target = e.target && e.target.closest ? e.target.closest('#compute, #btn-view-toggle, .btn-add-action, .year-tab-btn') : null;
          if (!target) return;
          const r = target.getBoundingClientRect();
          if (!r.width || !r.height) return;
          target.classList.add('hc-btn-ripple-host');
          const size = Math.max(r.width, r.height);
          const wave = document.createElement('span');
          wave.className = 'hc-btn-ripple-wave';
          wave.style.width = `${size}px`;
          wave.style.height = `${size}px`;
          wave.style.left = `${e.clientX - r.left - size / 2}px`;
          wave.style.top = `${e.clientY - r.top - size / 2}px`;
          target.appendChild(wave);
          setTimeout(() => wave.remove(), 520);
        });
      }

      // #11 Spotlight (--mx / --my) & #05 3D Tilt on fine-pointer desktop
      if (finePointer && !hcReducedMotion()) {
        document.addEventListener('pointermove', (e) => {
          if (e.pointerType !== 'mouse') return;
          const spot = e.target && e.target.closest ? e.target.closest('.btn-add-action, .year-dropdown-summary, .sem-dropdown-summary') : null;
          if (spot) {
            const r = spot.getBoundingClientRect();
            spot.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
            spot.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
            spot.classList.add('is-spotlight');
          }
          const tiltBtn = e.target && e.target.closest ? e.target.closest('.brand-nav-popup .brand-nav-btn') : null;
          if (tiltBtn) {
            const r = tiltBtn.getBoundingClientRect();
            const px = (e.clientX - r.left) / (r.width || 1) - 0.5;
            const py = (e.clientY - r.top) / (r.height || 1) - 0.5;
            const rx = Math.max(-6, Math.min(6, -py * 12));
            const ry = Math.max(-6, Math.min(6, px * 12));
            tiltBtn.style.transform = `perspective(420px) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) translateY(-2px) scale(1.06)`;
          }
        });
        document.addEventListener('pointerout', (e) => {
          const spot = e.target && e.target.closest ? e.target.closest('.btn-add-action, .year-dropdown-summary, .sem-dropdown-summary') : null;
          if (spot && (!e.relatedTarget || !spot.contains(e.relatedTarget))) {
            spot.classList.remove('is-spotlight');
          }
          const tiltBtn = e.target && e.target.closest ? e.target.closest('.brand-nav-popup .brand-nav-btn') : null;
          if (tiltBtn && (!e.relatedTarget || !tiltBtn.contains(e.relatedTarget))) {
            tiltBtn.style.transform = '';
          }
        });
      }
    })();
