// Read database tables
async function getTeams() {

    return await supabaseClient
        .from('teams')
        .select('*')
        .order('id', { ascending: true });

}

// Read employees

async function getEmployees() {

    return await supabaseClient
        .from('employees')
        .select('*');

}


// Read attendance

async function getAttendance() {

    return await supabaseClient
        .from('attendance')
        .select('*');

}

// Update attendance record
async function updateAttendanceRecord(id, changes) {
    return await supabaseClient
        .from('attendance')
        .update(changes)
        .eq('id', id)
        .select();
}

// Check-in
async function checkInAttendance(id) {
    return await updateAttendanceRecord(id, {
        status: 'present',
        check_in: new Date().toISOString()
    });
}

// Check-out
async function checkOutAttendance(id) {
    return await updateAttendanceRecord(id, {
        check_out: new Date().toISOString()
    });
}
// ========================================
// EMPLOYEE CREATE FUNCTION
// ========================================

async function insertEmployee(employee) {

    return await supabaseClient
        .from('employees')
        .insert(employee)
        .select();

}
// ========================================
// EMPLOYEE UPDATE FUNCTION
// ========================================

async function updateEmployee(id, changes) {

    return await supabaseClient
        .from('employees')
        .update(changes)
        .eq('id', id)
        .select();

}
// ========================================
// EMPLOYEE STATUS UPDATE FUNCTION
// ========================================

async function updateEmployeeStatus(id, isActive) {

    return await supabaseClient
        .from('employees')
        .update({
            is_active: isActive
        })
        .eq('id', id)
        .select();

}
// ========================================
// TEAM MANAGEMENT FUNCTIONS
// ========================================

// Create Team

async function insertTeam(team) {

    return await supabaseClient
        .from('teams')
        .insert(team)
        .select();

}


// Update Team

async function updateTeam(id, changes) {

    return await supabaseClient
        .from('teams')
        .update(changes)
        .eq('id', id)
        .select();

}


// Deactivate / Reactivate Team

async function updateTeamStatus(id, isActive) {

    return await updateTeam(id, {
        is_active: isActive
    });

}
// ========================================
// 24.3 FIELD REPORTS DATABASE API
// ========================================


// GET FIELD REPORTS

async function getFieldReports() {

    return await supabaseClient
        .from('field_reports')
        .select('*')
        .order('report_date', {
            ascending: false
        })
        .order('id', {
            ascending: false
        });

}


// INSERT FIELD REPORT

async function insertFieldReport(report) {

    return await supabaseClient
        .from('field_reports')
        .insert(report)
        .select();

}


// UPDATE FIELD REPORT

async function updateFieldReport(id, changes) {

    return await supabaseClient
        .from('field_reports')
        .update({
            ...changes,
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select();

}


// GET FIELD REPORTS BY TEAM

async function getFieldReportsByTeam(teamId) {

    return await supabaseClient
        .from('field_reports')
        .select('*')
        .eq('team_id', teamId)
        .order('report_date', {
            ascending: false
        });

}