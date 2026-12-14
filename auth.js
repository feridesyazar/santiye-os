// Login
async function login(email, password) {
    return await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
    });
}

// Logout
async function logout() {
    return await supabaseClient.auth.signOut();
}

// Check session
async function checkSession() {
    return await supabaseClient.auth.getSession();
}

// Reset password
async function updatePassword(newPassword) {
    return await supabaseClient.auth.updateUser({
        password: newPassword
    });
}

// Password Recovery Screen
supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
        const dialog = document.createElement('dialog');

        dialog.innerHTML = `
            <h2>Yeni Şifre Oluştur</h2>
            <form>
                <input type="password"
                    placeholder="Yeni şifreniz"
                    autocomplete="new-password"
                    minlength="12" required>
                <button type="submit">Şifreyi Kaydet</button>
            </form>
        `;

        document.body.appendChild(dialog);
        dialog.showModal();

        dialog.querySelector('form').onsubmit = async (e) => {
            e.preventDefault();

            const password = dialog.querySelector('input').value;
            const { error } = await updatePassword(password);

            if (error) {
                alert(error.message);
            } else {
                alert('Şifre başarıyla değiştirildi!');
                dialog.close();
                dialog.remove();
            }
        };
    }
});

// Send password reset email
async function resetPassword(email) {
    return await supabaseClient.auth.resetPasswordForEmail(
        email,
        {
            redirectTo: window.location.origin + window.location.pathname
        }
    );
}