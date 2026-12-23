/* Shared header behaviour for the pages other than the topic index: study list count and search. */
(function(){
  try{var n=(JSON.parse(localStorage.getItem('cfi-saved')||'[]')||[]).length,m=document.getElementById('msc');if(m&&n)m.textContent=' ('+n.toLocaleString('en-US')+')'}catch(e){}
  var f=document.getElementById('gform');
  if(f)f.addEventListener('submit',function(e){e.preventDefault();var q=document.getElementById('gq').value.trim();if(q.length<2){document.getElementById('gq').focus();return}location.href='search.html#q='+encodeURIComponent(q)});
})();
