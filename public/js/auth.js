// Login and Signup page controller
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  // Redirect already-authenticated users away from login/signup
  if (window.FHApi.state.user) {
    window.location.href = window.FHApi.state.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
    return;
  }

  const alertBox = document.getElementById('auth-alert');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');
  const submitBtn = document.getElementById('submit-btn');

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.FHApi.clearAlert(alertBox);
      submitBtn.disabled = true;

      try {
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        const data = await window.FHApi.apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });

        window.location.href = data.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
      } catch (err) {
        window.FHApi.showAlert(alertBox, err.message, 'error');
        submitBtn.disabled = false;
      }
    });
  }

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.FHApi.clearAlert(alertBox);
      submitBtn.disabled = true;

      try {
        const name = document.getElementById('name').value.trim();
        const email = document.getElementById('email').value.trim();
        const role = document.getElementById('role').value;
        const bio = document.getElementById('bio').value.trim();
        const password = document.getElementById('password').value;

        const data = await window.FHApi.apiRequest('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ name, email, role, bio, password })
        });

        window.location.href = data.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
      } catch (err) {
        window.FHApi.showAlert(alertBox, err.message, 'error');
        submitBtn.disabled = false;
      }
    });
  }
});
